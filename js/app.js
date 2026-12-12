// Flamewalker Chart Community Edition: application wiring. Views: Chart, Favorites, Calendar, About.
import { VENUES, TIMEFRAMES, TF_MS, loadHistory, fetchKlines, fetchQuotes, openLive, mergeBar } from './data.js';
import { movingAverages, wilderRSI, regularDivergences, relation369, atr, requiredMAHistory } from './indicators.js';
import { autoCountFromBars, DISCLAIMER } from './elliott.js';
import { detect as detectPatterns } from './patterns.js';
import { parseFeed, forInstrument } from './signals.js';
import { createFavorites, favoriteRow, instrumentKey } from './favorites.js';
import { formatPrice, formatPct, formatAge, splitSymbol, normalizeSymbol, escapeHTML } from './format.js';
import { sampleBars } from './sample.js';
import { createChart } from './chart.js';

export const VERSION = '0.1.0';
const $ = id => document.getElementById(id);
const storage = (() => { try { localStorage.setItem('fwce.t', '1'); localStorage.removeItem('fwce.t'); return localStorage; } catch { return null; } })();
const SETTINGS_KEY = 'fwce.settings.v1';
const LAYERS = [
  { id: 'EMA9', label: 'EMA 9', color: '#6ea8ff', group: 'Moving averages', on: true },
  { id: 'EMA55', label: 'EMA 55', color: '#b48cff', group: 'Moving averages', on: true },
  { id: 'EMA369', label: 'EMA 369', color: '#f2b544', group: 'Moving averages', on: true },
  { id: 'SMA9', label: 'SMA 9', color: '#6ea8ff', group: 'Moving averages', on: false, dash: true },
  { id: 'SMA55', label: 'SMA 55', color: '#b48cff', group: 'Moving averages', on: false, dash: true },
  { id: 'SMA369', label: 'SMA 369', color: '#f2b544', group: 'Moving averages', on: false, dash: true },
  { id: 'crosses', label: '369 crossings', color: '#f2b544', group: 'Analysis', on: true },
  { id: 'count', label: 'Elliott count', color: '#e7eaf0', group: 'Analysis', on: true },
  { id: 'targets', label: 'Targets', color: '#5ccfd0', group: 'Analysis', on: true },
  { id: 'patterns', label: 'Patterns', color: '#9aa4b8', group: 'Analysis', on: false },
  { id: 'rsi', label: 'RSI pane', color: '#c7b7ff', group: 'Studies', on: false },
  { id: 'divergences', label: 'RSI divergences', color: '#26c6a0', group: 'Studies', on: false },
  { id: 'volume', label: 'Volume', color: '#8a93a6', group: 'Studies', on: true },
  { id: 'signals', label: 'Signals feed', color: '#ef5b6c', group: 'Signals', on: true },
];

function loadSettings() {
  let s = null; try { s = JSON.parse(storage && storage.getItem(SETTINGS_KEY)); } catch { s = null; }
  s = s && typeof s === 'object' ? s : {};
  const inst = s.inst && (s.inst.sample || VENUES[s.inst.venue]) ? s.inst : { venue: 'binance-spot', symbol: 'BTCUSDT' };
  const layers = Object.fromEntries(LAYERS.map(l => [l.id, typeof (s.layers || {})[l.id] === 'boolean' ? s.layers[l.id] : l.on]));
  return { inst, tf: TIMEFRAMES.includes(s.tf) ? s.tf : '1d', layers, calYear: s.calYear };
}
const S = { ...loadSettings(), bars: [], sample: false, live: 'connecting', lastUpdate: 0, gen: 0, closeLive: null, poll: 0, feed: null, feedCfg: null, an: null, quotes: new Map(), view: 'chart', calendar: null };
const saveSettings = () => { try { storage && storage.setItem(SETTINGS_KEY, JSON.stringify({ inst: S.inst, tf: S.tf, layers: S.layers, calYear: S.calYear })); } catch { /* storage full or blocked */ } };
const favorites = createFavorites(storage, VENUES);

// ---------------------------------------------------------------- chart and analysis
const chart = createChart($('cv'), { onCrosshair: showOHLC, onNeedOlder: loadOlder });

function analyse(resetView = false) {
  const b = S.bars; if (!b.length) return;
  const closed = S.sample ? b : b.slice(0, -1); // live: the forming candle never feeds crossings, pivots or patterns
  const ma = movingAverages(b), rsi = wilderRSI(b.map(x => x.c)), atrV = atr(closed);
  const rel = relation369(closed, ma, 'EMA', atrV);
  const count = autoCountFromBars(b);
  const swings = (count.pivots || []).filter(q => !q.tent && q.at != null && q.at < closed.length).map(q => ({ i: q.i, p: q.p, at: q.at }));
  let patterns = [];
  try { patterns = detectPatterns(closed, swings, { developing: true }).slice(0, 2); } catch { patterns = []; }
  const divergences = regularDivergences(closed, rsi);
  S.an = { ma, rsi, rel, count, patterns, divergences };
  chart.setData(b, { tf: S.tf, resetView });
  pushOverlays(); renderChips(); renderHeader();
}

function pushOverlays() {
  if (!S.an) return;
  const L = S.layers, feedItems = forInstrument(S.feed, S.inst);
  chart.setOverlays({
    ma: S.an.ma, maVisible: Object.fromEntries(['EMA9', 'EMA55', 'EMA369', 'SMA9', 'SMA55', 'SMA369'].map(k => [k, L[k]])), maKind: 'EMA',
    crosses: S.an.rel.crosses, crossesVisible: L.crosses,
    count: S.an.count, countVisible: L.count, targetsVisible: L.targets,
    patterns: S.an.patterns, patternsVisible: L.patterns,
    rsi: S.an.rsi, rsiVisible: L.rsi, divergences: S.an.divergences, divergencesVisible: L.divergences,
    volumeVisible: L.volume,
    signals: feedItems, signalsVisible: L.signals && !S.sample, signalsStale: S.feed ? S.feed.stale : true,
    prevClose: S.bars.length > 1 ? S.bars[S.bars.length - 2].c : null,
  });
}

function renderHeader() {
  const { base, quote } = S.inst.sample ? { base: 'SAMPLE', quote: '' } : splitSymbol(S.inst.symbol);
  $('sym').innerHTML = `${escapeHTML(base)}${quote ? `<span class="q">/${escapeHTML(quote)}</span>` : ''}`;
  $('venue').textContent = S.inst.sample ? 'Synthetic' : VENUES[S.inst.venue].short;
  const b = S.bars, last = b[b.length - 1];
  $('price').textContent = last ? formatPrice(last.c) : '—';
  let ref = null, basis = '';
  if (last) {
    if (TF_MS[S.tf] < 864e5) { const t = last.t - 864e5; for (let i = b.length - 1; i >= 0; i--) if (b[i].t <= t) { ref = b[i].c; break; } basis = '24 h'; }
    else if (b.length > 1) { ref = b[b.length - 2].c; basis = S.tf === '1w' ? 'week' : 'day'; }
  }
  const pct = ref ? (last.c - ref) / ref * 100 : NaN;
  $('chg').textContent = Number.isFinite(pct) ? formatPct(pct) : '';
  $('chg').className = 'chg ' + (pct > 0 ? 'up' : pct < 0 ? 'down' : '');
  $('chg').title = basis ? `Change over the last ${basis}` : '';
  const fav = !S.inst.sample && favorites.has(S.inst);
  $('star').setAttribute('aria-pressed', String(fav)); $('star').hidden = !!S.inst.sample;
  $('star').setAttribute('aria-label', fav ? 'Remove from favorites' : 'Add to favorites');
  document.title = last && !S.inst.sample ? `${formatPrice(last.c)} ${base}/${quote} · Flamewalker Chart` : 'Flamewalker Chart';
}

function renderChips() {
  const a = S.an, chips = [];
  if (S.sample) chips.push(['warn', 'Sample data', 'synthetic, not market data']);
  else chips.push(['', VENUES[S.inst.venue].name, 'public data']);
  if (a.rel.ready && a.rel.distance) {
    const d = a.rel.distance, lc = a.rel.crosses[a.rel.crosses.length - 1];
    const crossText = lc ? ` · last cross ${lc.fast}${lc.dir > 0 ? '↑' : '↓'}369 ${S.bars.length - 2 - lc.i} bars ago` : '';
    chips.push(['g', 'EMA 369', `${formatPct(d.pct)}${d.atr != null ? ` · ${d.atr > 0 ? '+' : '−'}${Math.abs(d.atr).toFixed(1)} ATR` : ''}${crossText}`]);
  } else chips.push(['', 'EMA 369', `warming up · ${Math.min(S.bars.length, requiredMAHistory(369))}/${requiredMAHistory(369)} bars`]);
  if (S.layers.count && a.count) chips.push([a.count.lowConfidence ? 'warn' : '', 'Elliott', `${a.count.quality} · interpretation, not a forecast`]);
  if (S.layers.patterns) for (const p of a.patterns) chips.push(['', p.name, `${p.status.toLowerCase()} · measured-move target ${formatPrice(p.target)}`]);
  if (S.feedCfg && !S.sample) {
    if (!S.feed) chips.push(['bad', 'Signals', `${S.feedCfg.name} · not loaded`]);
    else if (!S.feed.ok) chips.push(['bad', 'Signals', `${S.feedCfg.name} · ${S.feed.error}`]);
    else {
      const n = forInstrument(S.feed, S.inst).length, age = S.feed.generatedAt ? formatAge(Date.now() - S.feed.generatedAt) + ' old' : 'age unknown';
      chips.push([S.feed.stale ? 'bad' : S.feed.quality === 'OK' ? '' : 'warn', 'Signals', `${S.feed.source} · ${age} · ${S.feed.quality}${S.feed.stale ? ' · STALE' : ''} · ${n} for this symbol · read-only`, S.feed.note]);
    }
  }
  $('chips').innerHTML = chips.map(([cls, k, v, note]) => `<span class="chip ${cls}"${note ? ` title="${escapeHTML(note)}"` : ''}><b>${escapeHTML(k)}</b> ${escapeHTML(v)}</span>`).join('');
}

function showOHLC(hit) {
  const el = $('ohlc');
  if (!hit) { el.textContent = ''; return; }
  const b = hit.bar, f = v => formatPrice(v);
  el.innerHTML = `${new Date(b.t).toLocaleString(undefined, { dateStyle: 'medium', timeStyle: TF_MS[S.tf] < 864e5 ? 'short' : undefined })} &nbsp;O <b>${f(b.o)}</b> H <b>${f(b.h)}</b> L <b>${f(b.l)}</b> C <b>${f(b.c)}</b>`;
}

// ---------------------------------------------------------------- data lifecycle
function setFresh(state, text, title = '') { S.live = state; const el = $('fresh'); el.className = 'fresh ' + state; el.textContent = text; el.title = title; }
function notice(text, retry = false) {
  const el = $('notice'); if (!text) { el.hidden = true; return; }
  el.hidden = false; el.innerHTML = `<div>${escapeHTML(text)}</div>${retry ? '<button class="ghost" data-act="retry">Retry</button> <button class="ghost" data-act="sample">Use sample data</button>' : ''}`;
}
$('notice').addEventListener('click', e => { const a = e.target.dataset.act; if (a === 'retry') load(); if (a === 'sample') load({ sample: true }); });

function stopLive() { if (S.closeLive) S.closeLive(); S.closeLive = null; clearInterval(S.poll); S.poll = 0; }

async function load(inst = S.inst, tf = S.tf) {
  const gen = ++S.gen; stopLive(); S.inst = inst; S.tf = tf; saveSettings(); renderTF(); notice(null);
  if (inst.sample) {
    S.bars = sampleBars({ tfMs: TF_MS[tf] }); S.sample = true; S.lastUpdate = 0;
    setFresh('sample', 'Sample data', 'Synthetic candles, not market data'); analyse(true); return;
  }
  setFresh('connecting', 'Loading'); renderHeader();
  try {
    const bars = await loadHistory(inst.venue, inst.symbol, tf);
    if (gen !== S.gen) return;
    if (!bars.length) throw new Error('no candles returned');
    S.bars = bars; S.sample = false; S.lastUpdate = Date.now(); analyse(true);
    setFresh('connecting', 'Connecting');
    S.closeLive = openLive(inst.venue, inst.symbol, tf, (bar, closedNow) => onBar(gen, bar, closedNow), st => onLive(gen, st));
  } catch (e) {
    if (gen !== S.gen) return;
    setFresh('offline', 'Offline');
    notice(`Could not load ${inst.symbol} from ${VENUES[inst.venue].name}: ${e.message || e}. Check the symbol, or try again.`, true);
  }
}

let analyseTimer = 0;
function onBar(gen, bar) {
  if (gen !== S.gen) return;
  const appended = mergeBar(S.bars, bar);
  S.lastUpdate = Date.now();
  if (appended) analyse(false);
  else { clearTimeout(analyseTimer); analyseTimer = setTimeout(() => { if (gen === S.gen) { const b = S.bars; S.an.ma = movingAverages(b); S.an.rsi = wilderRSI(b.map(x => x.c)); pushOverlays(); } }, 400); chart.dirty(); renderHeader(); }
}
async function pollOnce(gen) {
  try {
    const latest = await fetchKlines(S.inst.venue, S.inst.symbol, S.tf, { limit: 3 });
    if (gen !== S.gen) return;
    let appended = false; for (const k of latest) appended = mergeBar(S.bars, k) || appended;
    S.lastUpdate = Date.now(); if (S.live !== 'live') setFresh('stale', 'Delayed', 'Live stream unavailable: updating every 30 s');
    appended ? analyse(false) : (chart.dirty(), renderHeader());
  } catch { if (gen === S.gen && S.live !== 'live') setFresh('offline', 'Offline', 'Exchange unreachable'); }
}
function onLive(gen, st) {
  if (gen !== S.gen) return;
  if (st === 'live') { setFresh('live', 'Live', 'Streaming public candles'); clearInterval(S.poll); S.poll = 0; }
  else if (st === 'offline' && !S.poll) {
    // the stream dropped or never carried candles: keep the chart honest with REST updates until it returns
    pollOnce(gen); S.poll = setInterval(() => pollOnce(gen), 30000);
  }
}
setInterval(() => { // freshness: say how old the last update is once it stops being current
  if (S.sample || !S.bars.length || !S.lastUpdate) return;
  const age = Date.now() - S.lastUpdate;
  if (age > 90000 && S.live !== 'offline') setFresh('stale', `No update ${formatAge(age)}`, 'The last price may be out of date');
}, 5000);

let loadingOlder = false;
async function loadOlder() {
  if (loadingOlder || S.sample || !S.bars.length || S.bars.length > 6000) return;
  loadingOlder = true; const gen = S.gen;
  try {
    const older = await fetchKlines(S.inst.venue, S.inst.symbol, S.tf, { endTime: S.bars[0].t - 1 });
    if (gen !== S.gen || !older.length) return;
    const add = older.filter(b => b.t < S.bars[0].t);
    S.bars = add.concat(S.bars); chart.setData(S.bars, { tf: S.tf, prepended: add.length }); analyse(false);
  } catch { /* keep what we have */ } finally { loadingOlder = false; }
}

// ---------------------------------------------------------------- signals feed (optional, same origin)
async function loadSignalsConfig() {
  try {
    const r = await fetch('signals.config.json', { cache: 'no-store' }); if (!r.ok) return;
    const c = await r.json();
    if (!c || typeof c.url !== 'string' || !c.url || /^[a-z]+:/i.test(c.url) || c.url.startsWith('//')) return; // none, or relative same-origin paths only
    S.feedCfg = { url: c.url, name: String(c.name || 'Signals feed').slice(0, 40) };
    refreshFeed(); setInterval(refreshFeed, 60000);
  } catch { /* no feed configured */ }
}
async function refreshFeed() {
  if (!S.feedCfg) return;
  try { const r = await fetch(S.feedCfg.url, { cache: 'no-store' }); S.feed = r.ok ? parseFeed(await r.json(), S.feedCfg.name) : { ok: false, error: 'HTTP ' + r.status, items: [] }; }
  catch { S.feed = { ok: false, error: 'unreachable', items: [] }; }
  if (S.an) { pushOverlays(); renderChips(); }
}

// ---------------------------------------------------------------- favorites
let quoteTimer = 0;
async function refreshQuotes() {
  const list = favorites.list(); if (!list.length) return renderFavorites();
  try { const q = await fetchQuotes(list); for (const [k, v] of q) S.quotes.set(k, v); } catch { /* rows keep their last state */ }
  renderFavorites();
}
function renderFavorites() {
  const list = favorites.list(), now = Date.now();
  $('favList').innerHTML = list.length ? list.map(f => {
    const r = favoriteRow(f, S.quotes.get(instrumentKey(f)), VENUES, now);
    return `<li data-key="${escapeHTML(r.key)}"><button class="open" data-open="${escapeHTML(r.key)}">
      <span class="t">${escapeHTML(r.base)}<span>/${escapeHTML(r.quoteAsset)}</span></span><span class="p ${r.hasPrice ? '' : 'missing'}">${escapeHTML(r.priceText)}</span>
      <span class="v">${escapeHTML(VENUES[r.venue].name)}</span><span class="f ${r.fresh.state}">${escapeHTML(r.fresh.text)}</span></button>
      <span class="ed"><button data-up="${escapeHTML(r.key)}" aria-label="Move up">↑</button><button data-down="${escapeHTML(r.key)}" aria-label="Move down">↓</button><button data-del="${escapeHTML(r.key)}" aria-label="Remove">✕</button></span></li>`;
  }).join('') : '<li class="sub empty">No favorites yet. Add a symbol below, or tap the star on a chart.</li>';
  $('pickFavs').innerHTML = list.map(f => `<li><button class="open" data-open="${escapeHTML(instrumentKey(f))}"><span class="t">${escapeHTML(splitSymbol(f.symbol).base)}<span>/${escapeHTML(splitSymbol(f.symbol).quote)}</span></span><span class="v">${escapeHTML(VENUES[f.venue].name)}</span></button></li>`).join('');
}
const fromKey = k => { const i = k.indexOf(':'); return { venue: k.slice(0, i), symbol: k.slice(i + 1) }; };
function onFavClick(e) {
  const t = e.target.closest('button'); if (!t) return;
  if (t.dataset.open) { closeSheets(); showView('chart'); load(fromKey(t.dataset.open), S.tf); }
  else if (t.dataset.del) { favorites.remove(fromKey(t.dataset.del)); renderFavorites(); renderHeader(); }
  else if (t.dataset.up) { favorites.move(fromKey(t.dataset.up), -1); renderFavorites(); }
  else if (t.dataset.down) { favorites.move(fromKey(t.dataset.down), 1); renderFavorites(); }
}
$('favList').addEventListener('click', onFavClick); $('pickFavs').addEventListener('click', onFavClick);
$('favEdit').addEventListener('click', () => { const on = $('favEdit').getAttribute('aria-pressed') !== 'true'; $('favEdit').setAttribute('aria-pressed', String(on)); $('favEdit').textContent = on ? 'Done' : 'Edit'; $('favList').classList.toggle('editing', on); });
$('favAdd').addEventListener('submit', async e => {
  e.preventDefault(); const sym = normalizeSymbol($('favSym').value), venue = $('favVenue').value, name = VENUES[venue].name;
  if (!sym) return;
  if (favorites.has({ venue, symbol: sym })) { $('favNote').textContent = `${sym} on ${name} is already a favorite.`; return; }
  $('favNote').textContent = `Checking ${sym} on ${name}…`;
  // ask the venue first: an unlisted symbol is refused instead of becoming a row that can never show a price
  const q = (await fetchQuotes([{ venue, symbol: sym }])).get(`${venue}:${sym}`);
  if (q && q.error && q.status === 400) { $('favNote').textContent = `${sym} isn't listed on ${name}.`; return; }
  favorites.add(venue, sym); if (q) S.quotes.set(`${venue}:${sym}`, q);
  $('favNote').textContent = q && q.error ? `${sym} on ${name} added. ${name} could not be reached to confirm it.` : `${sym} on ${name} added.`;
  $('favSym').value = ''; renderFavorites(); renderHeader();
});
$('star').addEventListener('click', () => { if (S.inst.sample) return; if (favorites.has(S.inst)) favorites.remove(S.inst); else favorites.add(S.inst.venue, S.inst.symbol); renderHeader(); renderFavorites(); });

// ---------------------------------------------------------------- calendar
async function renderCalendar() {
  if (!S.calendar) {
    try { S.calendar = await (await fetch('data/calendar.json')).json(); } catch { $('calList').innerHTML = '<li class="sub">The calendar could not be loaded.</li>'; return; }
  }
  const years = Object.keys(S.calendar.years).sort(), now = new Date(), thisYear = String(now.getFullYear());
  if (!years.includes(String(S.calYear))) S.calYear = years.includes(thisYear) ? thisYear : years[years.length - 1];
  $('calYears').innerHTML = years.map(y => `<button data-year="${y}" aria-pressed="${y === String(S.calYear)}">${y}</button>`).join('');
  const today = now.toISOString().slice(0, 10), cls = t => (t.startsWith('Astrology') ? 'astro' : t.startsWith('BaZi') ? 'bazi' : 'num');
  let month = '', html = '';
  for (const e of S.calendar.years[S.calYear]) {
    const d = new Date(e.date + 'T' + (e.time || '12:00') + ':00Z'), m = d.toLocaleDateString(undefined, { month: 'long', timeZone: 'UTC' });
    if (m !== month) { month = m; html += `<li class="m">${escapeHTML(m)}</li>`; }
    html += `<li class="e ${e.date < today ? 'past' : ''}"><div class="d">${d.getUTCDate()}<small>${e.time ? escapeHTML(e.time) + ' UTC' : 'all day'}</small></div>
      <div><div class="ti"><span class="tr ${cls(e.tradition)}">${escapeHTML(e.tradition.split(' (')[0])}</span>${escapeHTML(e.title)}</div></div><div class="r">${escapeHTML(e.reason)}</div></li>`;
  }
  $('calList').innerHTML = html;
}
$('calYears').addEventListener('click', e => { const y = e.target.dataset.year; if (y) { S.calYear = y; saveSettings(); renderCalendar(); } });

// ---------------------------------------------------------------- views, sheets, controls
function showView(v) {
  S.view = v;
  for (const b of $('tabs').querySelectorAll('button')) { if (b.dataset.view === v) b.setAttribute('aria-current', 'page'); else b.removeAttribute('aria-current'); }
  for (const id of ['chart', 'fav', 'cal', 'about']) $('view-' + id).hidden = id !== v;
  clearInterval(quoteTimer); quoteTimer = 0;
  if (v === 'fav') { renderFavorites(); refreshQuotes(); quoteTimer = setInterval(refreshQuotes, 15000); }
  if (v === 'cal') renderCalendar();
  if (v === 'chart') chart.resize();
}
$('tabs').addEventListener('click', e => { const v = e.target.dataset.view; if (v) showView(v); });

function renderTF() { $('tfs').innerHTML = TIMEFRAMES.map(t => `<button data-tf="${t}" aria-pressed="${t === S.tf}">${t.toUpperCase().replace('M', 'm')}</button>`).join(''); }
$('tfs').addEventListener('click', e => { const t = e.target.dataset.tf; if (t && t !== S.tf) load(S.inst, t); });

function renderToggles() {
  let group = '', html = '';
  for (const l of LAYERS) {
    if (l.group !== group) { group = l.group; html += `<div class="h">${escapeHTML(group)}</div>`; }
    html += `<label><input type="checkbox" data-layer="${l.id}" ${S.layers[l.id] ? 'checked' : ''}><span class="sw ${l.id}"></span>${escapeHTML(l.label)}</label>`;
  }
  html += `<p class="sub note">${escapeHTML(DISCLAIMER)}</p>`;
  $('toggles').innerHTML = html;
}
$('toggles').addEventListener('change', e => { const id = e.target.dataset.layer; if (!id) return; S.layers[id] = e.target.checked; saveSettings(); pushOverlays(); renderChips(); });

function openSheet(id) { $(id).hidden = false; const f = $(id).querySelector('input,button'); if (f) f.focus(); }
function closeSheets() { for (const id of ['layers', 'picker']) $(id).hidden = true; }
for (const id of ['layers', 'picker']) $(id).addEventListener('click', e => { if (e.target.id === id || e.target.hasAttribute('data-close')) closeSheets(); });
document.addEventListener('keydown', e => { if (e.key === 'Escape') closeSheets(); });
$('layersBtn').addEventListener('click', () => { renderToggles(); openSheet('layers'); });
$('instBtn').addEventListener('click', () => { renderFavorites(); $('pickSym').value = S.inst.sample ? '' : S.inst.symbol; $('pickVenue').value = S.inst.venue || 'binance-spot'; openSheet('picker'); });
$('pickForm').addEventListener('submit', e => { e.preventDefault(); const s = normalizeSymbol($('pickSym').value); if (!s) return; closeSheets(); showView('chart'); load({ venue: $('pickVenue').value, symbol: s }, S.tf); });
$('pickSample').addEventListener('click', () => { closeSheets(); showView('chart'); load({ sample: true }, S.tf); });
$('fresh').addEventListener('click', () => { const age = S.lastUpdate ? formatAge(Date.now() - S.lastUpdate) : 'never'; notice(S.sample ? 'Sample data: synthetic candles, not market data.' : `Source: ${VENUES[S.inst.venue].name} public data. Last update ${age} ago.`); setTimeout(() => notice(null), 3500); });

const venueOptions = Object.entries(VENUES).map(([k, v]) => `<option value="${k}">${escapeHTML(v.name)}</option>`).join('');
$('favVenue').innerHTML = venueOptions; $('pickVenue').innerHTML = venueOptions;

// ---------------------------------------------------------------- about, export and import
$('aboutData').textContent = 'Candles and quotes come straight from Binance’s public market-data endpoints, requested by your own browser: no account, no key, no server in between. Binance’s terms apply to their data. Prices can differ between venues: BTCUSDT on Spot and on USDⓈ-M futures are separate instruments here.';
$('build').textContent = `Version ${VERSION}`;
$('exportBtn').addEventListener('click', () => {
  const blob = new Blob([JSON.stringify({ app: 'flamewalker-chart-ce', version: VERSION, exported_at: new Date().toISOString(), settings: { inst: S.inst, tf: S.tf, layers: S.layers }, favorites: favorites.list() }, null, 1)], { type: 'application/json' });
  const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = 'flamewalker-chart-settings.json'; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 2000);
  $('ioNote').textContent = 'Settings exported.';
});
$('importFile').addEventListener('change', async e => {
  const f = e.target.files[0]; if (!f) return;
  try {
    const j = JSON.parse(await f.text());
    if (j.app !== 'flamewalker-chart-ce') throw new Error('not a Flamewalker Chart settings file');
    if (Array.isArray(j.favorites)) favorites.replaceAll(j.favorites);
    if (j.settings) { if (j.settings.layers) for (const l of LAYERS) if (typeof j.settings.layers[l.id] === 'boolean') S.layers[l.id] = j.settings.layers[l.id]; if (TIMEFRAMES.includes(j.settings.tf)) S.tf = j.settings.tf; if (j.settings.inst && (j.settings.inst.sample || VENUES[j.settings.inst.venue])) S.inst = j.settings.inst; }
    saveSettings(); $('ioNote').textContent = 'Settings imported.'; renderFavorites(); load();
  } catch (err) { $('ioNote').textContent = 'Import failed: ' + (err.message || err); }
  e.target.value = '';
});

// ---------------------------------------------------------------- start
renderTF(); renderHeader(); loadSignalsConfig(); load();
if ('serviceWorker' in navigator && location.protocol.startsWith('http')) navigator.serviceWorker.register('sw.js').catch(() => {});
