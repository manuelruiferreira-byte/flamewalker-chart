import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join, extname, relative, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createFavorites, favoriteRow, instrumentKey, DEFAULT_FAVORITES } from '../js/favorites.js';
import { formatPrice, freshness, MISSING, normalizeSymbol } from '../js/format.js';
import { VENUES, fetchQuotes, parseKlines, mergeBar } from '../js/data.js';
import { parseFeed, forInstrument } from '../js/signals.js';

const memory = () => { const m = new Map(); return { getItem: k => (m.has(k) ? m.get(k) : null), setItem: (k, v) => m.set(k, String(v)), removeItem: k => m.delete(k) }; };

test('Favorites: the same ticker on two venues is two instruments, saved locally, removed independently', () => {
  const store = memory(), fav = createFavorites(store, VENUES);
  assert.deepEqual(fav.list().map(instrumentKey), DEFAULT_FAVORITES.map(instrumentKey));
  assert.equal(fav.add('binance-spot', 'BTCUSDT'), false, 'duplicate on the same venue is refused');
  assert.ok(fav.has({ venue: 'binance-spot', symbol: 'BTCUSDT' }) && fav.has({ venue: 'binance-usdm', symbol: 'BTCUSDT' }));
  fav.remove({ venue: 'binance-usdm', symbol: 'BTCUSDT' });
  assert.ok(fav.has({ venue: 'binance-spot', symbol: 'BTCUSDT' }));
  assert.ok(!fav.has({ venue: 'binance-usdm', symbol: 'BTCUSDT' }));
  assert.ok(fav.add('binance-usdm', 'btc'), 'a bare base gets USDT');
  const again = createFavorites(store, VENUES);
  assert.deepEqual(again.list().map(instrumentKey), fav.list().map(instrumentKey), 'persists across reloads');
  assert.equal(createFavorites(null, VENUES).list().length, 3, 'works without storage (private mode)');
});

test('Favorites: each venue gets its own price; a missing or failed price shows a dash, never zero', async () => {
  const calls = [];
  const fakeFetch = async url => {
    calls.push(url);
    if (url.includes('fapi.binance.com')) return { ok: true, json: async () => ({ symbol: 'BTCUSDT', price: '98410.10', time: 1765500000000 }) };
    if (url.includes('ETHUSDT')) return { ok: false, status: 503, json: async () => ({}) };
    if (url.includes('BTCUSDT')) return { ok: true, json: async () => ({ symbol: 'BTCUSDT', price: '98452.33' }) };
    return { ok: false, status: 400, json: async () => ({ msg: 'Invalid symbol.' }) };
  };
  const insts = [{ venue: 'binance-spot', symbol: 'BTCUSDT' }, { venue: 'binance-usdm', symbol: 'BTCUSDT' }, { venue: 'binance-spot', symbol: 'ETHUSDT' }, { venue: 'binance-spot', symbol: 'NOPEUSDT' }];
  const q = await fetchQuotes(insts, fakeFetch, () => 1765500005000);
  assert.equal(q.get('binance-spot:BTCUSDT').price, 98452.33);
  assert.equal(q.get('binance-usdm:BTCUSDT').price, 98410.1);
  assert.notEqual(q.get('binance-spot:BTCUSDT').price, q.get('binance-usdm:BTCUSDT').price);
  assert.equal(q.get('binance-spot:NOPEUSDT').status, 400, 'an unlisted symbol is told apart from an outage');
  assert.equal(q.get('binance-spot:ETHUSDT').status, 503);
  for (const k of ['binance-spot:ETHUSDT', 'binance-spot:NOPEUSDT']) {
    assert.ok(q.get(k).error, k + ' reports an error');
    const row = favoriteRow(insts.find(i => instrumentKey(i) === k), q.get(k), VENUES, 1765500005000);
    assert.equal(row.priceText, MISSING); assert.equal(row.hasPrice, false); assert.equal(row.fresh.state, 'missing');
  }
  for (const bad of [null, undefined, NaN, 0, -1, '12', Infinity]) assert.equal(formatPrice(bad), MISSING, `formatPrice(${String(bad)})`);
  assert.notEqual(formatPrice(0.00004321), MISSING); assert.equal(formatPrice(0.00004321), '0.00004321');
  const row = favoriteRow(insts[1], q.get('binance-usdm:BTCUSDT'), VENUES, 1765500005000);
  assert.equal(row.priceText, '98,410.10'); assert.equal(row.fresh.state, 'live'); assert.equal(row.venueLabel, 'Perp');
});

test('Quote freshness turns stale and says how old the last price is', () => {
  assert.deepEqual(freshness(1000, 1000 + 2000), { state: 'live', text: 'just now' });
  assert.equal(freshness(0, 30000).state, 'live');
  const st = freshness(0, 10 * 60000); assert.equal(st.state, 'stale'); assert.match(st.text, /^last 10 min ago$/);
  assert.equal(freshness(NaN).state, 'missing');
  assert.equal(normalizeSymbol(' eth-usdt '), 'ETHUSDT'); assert.equal(normalizeSymbol('sol'), 'SOLUSDT');
});

test('Candles: malformed rows are dropped; a live bar replaces the forming candle or appends a new one', () => {
  const bars = parseKlines([[1, '1', '2', '0.5', '1.5', '10'], [2, 'x', '2', '1', '0', '1'], [3, '1', '1', '2', '1', '1']]);
  assert.equal(bars.length, 1);
  assert.equal(mergeBar(bars, { t: 1, o: 1, h: 3, l: 0.5, c: 2.5, v: 12 }), false); assert.equal(bars[0].c, 2.5);
  assert.equal(mergeBar(bars, { t: 2, o: 2.5, h: 2.6, l: 2.4, c: 2.5, v: 1 }), true); assert.equal(bars.length, 2);
});

test('Signals: read-only, with source and freshness; stale feeds are flagged', () => {
  const now = Date.parse('2026-12-12T12:00:00Z');
  const feed = parseFeed({ schema_version: 'sentinel-flamewalker-review.v1', generated_at: '2026-12-12T11:50:00Z', freshness: 'OK',
    data_note: 'Indicative closed candles from another venue; prices may differ.',
    tickets: [{ chart_symbol: 'PENDLEUSDT', direction: 'BEARISH', ticket_state: 'FIRED', opportunity_state: 'BEARISH_REVERSAL_CANDIDATE', trigger_candle_close: '2026-12-12T11:45:00Z', price: 0.93 }] }, 'Sentinel', now);
  assert.ok(feed.ok); assert.equal(feed.source, 'Sentinel'); assert.equal(feed.stale, false); assert.equal(feed.quality, 'OK');
  assert.match(feed.note, /another venue/, "the feed's own data note travels with it");
  assert.equal(parseFeed({ schema_version: 'sentinel-flamewalker-review.v1', generated_at: '2026-12-12T11:50:00Z', freshness: 'DEGRADED', tickets: [] }, 'S', now).stale, false);
  assert.equal(parseFeed({ schema_version: 'sentinel-flamewalker-review.v1', generated_at: '2026-12-12T11:50:00Z', freshness: 'STALE', tickets: [] }, 'S', now).stale, true, 'a feed that calls itself stale is stale');
  assert.equal(forInstrument(feed, { venue: 'binance-spot', symbol: 'PENDLEUSDT' }).length, 1);
  assert.equal(forInstrument(feed, { venue: 'binance-spot', symbol: 'BTCUSDT' }).length, 0);
  assert.equal(parseFeed({ schema: 'fwce.signals.v1', generated_at: '2026-12-12T10:00:00Z', signals: [] }, 'x', now).stale, true, 'two hours old is stale');
  assert.equal(parseFeed({ hello: 1 }).ok, false);
  const json = JSON.stringify(feed);
  assert.ok(!/order|execute/i.test(json));
});

test('Calendar: sparse, each entry has a date, a tradition and a one-line reason; nothing reads as a market call', () => {
  const cal = JSON.parse(readFileSync(new URL('../data/calendar.json', import.meta.url)));
  assert.equal(cal.schema, 'fwce.calendar.v1'); assert.match(cal.note, /Not market signals/);
  const traditions = new Set(['Astrology (Western, tropical)', 'BaZi (Chinese Four Pillars)', 'Numerology (Pythagorean)']);
  for (const [year, events] of Object.entries(cal.years)) {
    assert.ok(events.length >= 4 && events.length <= 16, `${year}: ${events.length} events`);
    const months = new Set(events.map(e => e.date.slice(0, 7)));
    assert.ok(events.length <= 16 && months.size <= 12);
    for (const e of events) {
      assert.match(e.date, /^\d{4}-\d{2}-\d{2}$/); assert.ok(e.date.startsWith(year));
      assert.ok(traditions.has(e.tradition), e.tradition);
      assert.ok(e.title && e.reason && e.reason.length <= 180 && !e.reason.includes('\n'), e.title);
      assert.ok(!/\b(price|buy|sell|bull|bear|crash|pump|rally|profit|trade|market)\b/i.test(e.title + ' ' + e.reason), 'market language: ' + e.title);
      assert.ok(!/\b(natal|birth|born|horoscope for you|your chart)\b/i.test(e.title + ' ' + e.reason), 'personal reading: ' + e.title);
    }
    for (const t of traditions) assert.ok(events.some(e => e.tradition === t), `${year} has ${t}`);
  }
  const y26 = cal.years['2026'].map(e => e.date + ' ' + e.title);
  for (const known of ['2026-02-17 Annular solar eclipse', '2026-08-12 Total solar eclipse', '2026-02-20 Saturn\u2013Neptune conjunction', '2026-06-30 Jupiter enters Leo']) assert.ok(y26.includes(known), known);
});

// ---- release hygiene: the public tree carries no keys, private hosts or local paths, and no hosts beyond the public data endpoints
// (the author also runs a private pre-publication scan for personal details, kept outside this repository)
const ROOT = fileURLToPath(new URL('..', import.meta.url)); // a real path on every OS, Windows included
const rel = f => relative(ROOT, f).split(sep).join('/');
const SKIP = new Set(['node_modules', '.git', 'tests']);
function files(dir) { return readdirSync(dir).flatMap(n => (SKIP.has(n) ? [] : statSync(join(dir, n)).isDirectory() ? files(join(dir, n)) : [join(dir, n)])); }
const TEXT = new Set(['.js', '.mjs', '.html', '.css', '.json', '.md', '.webmanifest', '.txt', '']);

test('Release tree: no keys, tokens, private hosts, private addresses or local paths', () => {
  const forbidden = [/[a-z0-9-]+\.ts\.net\b/i, /\btail[a-f0-9]{6}\b/i, /ngrok/i, /C:\\Users|[A-Z]:\\[A-Za-z]|\/Users\/[a-z]|\/home\/[a-z]|My Drive/,
    /api[_-]?key|secret|X-MBX-APIKEY|Bearer |-----BEGIN [A-Z ]*PRIVATE KEY/i, /\bgh[opsu]_[A-Za-z0-9]{20,}|github_pat_|\bAKIA[0-9A-Z]{16}\b|\bxox[abprs]-|\bsk-[A-Za-z0-9]{20,}/,
    /\b100\.(6[4-9]|[7-9]\d|1[01]\d|12[0-7])\.\d+\.\d+\b/, /\b(?:10(?:\.\d{1,3}){3}|192\.168(?:\.\d{1,3}){2}|172\.(?:1[6-9]|2\d|3[01])(?:\.\d{1,3}){2})\b/, /https?:\/\/[^\s/:@]+:[^\s/@]+@/];
  const hits = [];
  for (const f of files(ROOT)) {
    if (!TEXT.has(extname(f))) continue;
    if (f.endsWith('package-lock.json')) continue;
    const text = readFileSync(f, 'utf8');
    for (const re of forbidden) { const m = text.match(re); if (m) hits.push(`${rel(f)}: ${m[0]}`); }
  }
  assert.deepEqual(hits, []);
});

test('Release tree: the only e-mail address is the one the MIT notice requires', () => {
  const allowed = new Set(['THIRD_PARTY_NOTICES.md cosinekitty@gmail.com']);
  const seen = [];
  for (const f of files(ROOT)) {
    if (!TEXT.has(extname(f)) || f.endsWith('package-lock.json')) continue;
    for (const m of readFileSync(f, 'utf8').matchAll(/[A-Za-z0-9._%+-]+@[A-Za-z0-9-]+\.[A-Za-z0-9.-]+/g)) seen.push(`${rel(f)} ${m[0]}`);
  }
  assert.deepEqual(seen.filter(s => !allowed.has(s)), []);
});

test('Release tree: images carry no embedded text, EXIF or timestamps', () => {
  for (const f of files(ROOT).filter(n => n.endsWith('.png'))) {
    const b = readFileSync(f), chunks = [];
    assert.equal(b.subarray(1, 4).toString('latin1'), 'PNG', `${rel(f)} is a PNG`);
    for (let i = 8; i + 8 <= b.length;) { const len = b.readUInt32BE(i), type = b.subarray(i + 4, i + 8).toString('latin1'); chunks.push(type); i += 12 + len; }
    assert.deepEqual(chunks.filter(c => ['tEXt', 'zTXt', 'iTXt', 'eXIf', 'tIME'].includes(c)), [], rel(f));
  }
});

test('Release tree: shipped code only talks to the declared public endpoints', () => {
  const allowed = new Set(['https://data-api.binance.vision', 'https://api.binance.com', 'https://fapi.binance.com', 'wss://data-stream.binance.vision', 'wss://stream.binance.com:9443', 'wss://fstream.binance.com', 'https://www.binance.com']);
  const seen = new Set();
  for (const f of files(ROOT)) if (/\.(js|html|css)$/.test(f) && !rel(f).startsWith('tools/')) for (const m of readFileSync(f, 'utf8').matchAll(/\b(?:https?|wss?):\/\/[a-z0-9.-]+(?::\d+)?/gi)) seen.add(m[0]);
  seen.delete('http://www.w3.org'); // SVG namespace, not a request
  assert.deepEqual([...seen].filter(u => !allowed.has(u)), []);
  const csp = readFileSync(join(ROOT, 'index.html'), 'utf8').match(/connect-src ([^;]+);/)[1].split(/\s+/).filter(x => x && x !== "'self'");
  for (const u of csp) assert.ok(allowed.has(u), 'CSP allows ' + u);
});

test('Service worker: caches only app files, and on update deletes only its own older caches', () => {
  const sw = readFileSync(join(ROOT, 'sw.js'), 'utf8');
  const name = sw.match(/const CACHE = '([^']+)'/)[1];
  assert.ok(name.startsWith('fwce-'), 'cache names carry the app prefix');
  assert.match(sw, /k\.startsWith\('fwce-'\) && k !== CACHE/, 'other apps on the same origin keep their caches');
  assert.doesNotMatch(sw, /keys\.filter\(k => k !== CACHE\)/);
  const pkg = JSON.parse(readFileSync(join(ROOT, 'package.json'), 'utf8'));
  assert.equal(name, 'fwce-' + pkg.version, 'a new release gets a new cache');
});
