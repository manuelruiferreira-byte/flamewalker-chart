// Public market data, fetched by the viewer's own browser straight from the exchange's public endpoints.
// No account, no API key, no proxy, and nothing redistributed by this application.

export const VENUES = {
  'binance-spot': {
    name: 'Binance Spot', short: 'Spot',
    rest: ['https://data-api.binance.vision', 'https://api.binance.com'],
    klines: '/api/v3/klines', maxLimit: 1000,
    ws: ['wss://data-stream.binance.vision/stream', 'wss://stream.binance.com:9443/stream'],
    terms: 'https://www.binance.com/en/terms',
  },
  'binance-usdm': {
    name: 'Binance USDⓈ-M Futures', short: 'Perp',
    rest: ['https://fapi.binance.com'],
    klines: '/fapi/v1/klines', maxLimit: 1000,
    // Since Binance's 2026 routing upgrade, USDⓈ-M kline streams live under /market. The bare root still opens
    // a socket, but it only carries high-frequency public data, so a kline subscription there stays silent.
    ws: ['wss://fstream.binance.com/market/stream'],
    terms: 'https://www.binance.com/en/terms',
  },
};

export const TIMEFRAMES = ['15m', '1h', '4h', '1d', '1w'];
export const TF_MS = { '15m': 9e5, '1h': 36e5, '4h': 144e5, '1d': 864e5, '1w': 6048e5 };
export const HISTORY_BARS = 1700; // enough for the 369 EMA to finish its warm-up (1,644 bars)
const TIMEOUT_MS = 10000;

/** Binance kline rows to bars; malformed rows are dropped. */
export function parseKlines(rows) {
  if (!Array.isArray(rows)) throw new Error('Unexpected candle response');
  return rows.map(k => ({ t: Number(k[0]), o: Number(k[1]), h: Number(k[2]), l: Number(k[3]), c: Number(k[4]), v: Number(k[5]) }))
    .filter(k => Number.isFinite(k.t) && Number.isFinite(k.c) && k.c > 0 && k.h >= k.l && k.l > 0);
}

/** Insert or replace a live bar; returns true when a new bar was appended. */
export function mergeBar(bars, bar) {
  const last = bars[bars.length - 1];
  if (!last || bar.t > last.t) { bars.push(bar); return true; }
  if (bar.t === last.t) bars[bars.length - 1] = bar;
  return false;
}

async function getJSON(urls, fetchImpl) {
  let lastError;
  for (const url of urls) {
    const ctl = typeof AbortController !== 'undefined' ? new AbortController() : null;
    const timer = ctl ? setTimeout(() => ctl.abort(), TIMEOUT_MS) : 0;
    try {
      const r = await fetchImpl(url, { signal: ctl ? ctl.signal : undefined, cache: 'no-store' });
      if (!r.ok) {
        let msg = 'HTTP ' + r.status; try { const body = await r.json(); msg = body.msg || msg; } catch { /* keep status */ }
        lastError = Object.assign(new Error(msg), { status: r.status });
        if (r.status === 400) break; // unknown symbol: no point asking the mirror
        continue;
      }
      return await r.json();
    } catch (e) { lastError = e; } finally { clearTimeout(timer); }
  }
  throw lastError || new Error('Public market data is unreachable');
}

export async function fetchKlines(venue, symbol, tf, { endTime, limit } = {}, fetchImpl = globalThis.fetch) {
  const v = VENUES[venue]; if (!v) throw new Error('Unknown venue ' + venue);
  const q = `?symbol=${encodeURIComponent(symbol)}&interval=${encodeURIComponent(tf)}&limit=${limit || v.maxLimit}` + (endTime != null ? `&endTime=${endTime}` : '');
  return parseKlines(await getJSON(v.rest.map(b => b + v.klines + q), fetchImpl));
}

/** Enough history for every indicator, paging backwards; stops early when the exchange has no older candles. */
export async function loadHistory(venue, symbol, tf, want = HISTORY_BARS, fetchImpl = globalThis.fetch) {
  let bars = await fetchKlines(venue, symbol, tf, {}, fetchImpl);
  while (bars.length && bars.length < want) {
    const older = await fetchKlines(venue, symbol, tf, { endTime: bars[0].t - 1 }, fetchImpl);
    if (!older.length) break;
    bars = older.filter(b => b.t < bars[0].t).concat(bars);
    if (older.length < VENUES[venue].maxLimit) break;
  }
  return bars;
}

/** Latest prices for favorites. Returns Map(key -> { price, at, source } | { error }). A failed quote is never 0. */
export async function fetchQuotes(instruments, fetchImpl = globalThis.fetch, now = () => Date.now()) {
  const out = new Map(), key = i => `${i.venue}:${i.symbol}`;
  const spot = instruments.filter(i => i.venue === 'binance-spot').map(i => i.symbol);
  const perp = instruments.filter(i => i.venue === 'binance-usdm').map(i => i.symbol);
  const jobs = [];
  if (spot.length) {
    jobs.push((async () => {
      // one call per symbol: a single unknown symbol must not blank the others
      await Promise.all(spot.map(async s => {
        try {
          const j = await getJSON(VENUES['binance-spot'].rest.map(b => `${b}/api/v3/ticker/price?symbol=${encodeURIComponent(s)}`), fetchImpl);
          const p = Number(j.price);
          out.set(key({ venue: 'binance-spot', symbol: s }), p > 0 ? { price: p, at: now(), source: 'Binance Spot' } : { error: 'no price' });
        } catch (e) { out.set(key({ venue: 'binance-spot', symbol: s }), { error: e.message || 'unavailable', status: e.status || 0 }); }
      }));
    })());
  }
  if (perp.length) {
    jobs.push(Promise.all(perp.map(async s => {
      try {
        const j = await getJSON(VENUES['binance-usdm'].rest.map(b => `${b}/fapi/v1/ticker/price?symbol=${encodeURIComponent(s)}`), fetchImpl);
        const p = Number(j.price), at = Number(j.time);
        out.set(key({ venue: 'binance-usdm', symbol: s }), p > 0 ? { price: p, at: Number.isFinite(at) && at > 0 ? at : now(), source: 'Binance USDⓈ-M' } : { error: 'no price' });
      } catch (e) { out.set(key({ venue: 'binance-usdm', symbol: s }), { error: e.message || 'unavailable', status: e.status || 0 }); }
    })));
  }
  await Promise.all(jobs);
  return out;
}

/**
 * Live candles over the exchange's public WebSocket, with mirror fallback and reconnects.
 * onBar(bar, closed) for every update; onState('live' | 'connecting' | 'offline'), reported on change only.
 * A socket that opens but carries no candles counts as down: no candle within `firstMs` of connecting, or a
 * silence longer than `silenceMs` once live, drops the socket and reports 'offline' so the caller can poll.
 */
export function openLive(venue, symbol, tf, onBar, onState, { firstMs = 12000, silenceMs = 60000, WS = globalThis.WebSocket } = {}) {
  const v = VENUES[venue], stream = `${symbol.toLowerCase()}@kline_${tf}`;
  let ws = null, attempt = 0, closed = false, timer = 0, watchdog = 0, state = '';
  const report = s => { if (s !== state) { state = s; onState(s); } };
  const detach = () => { if (!ws) return; ws.onopen = ws.onmessage = ws.onerror = ws.onclose = null; try { ws.close(); } catch { /* already closed */ } ws = null; };
  const retry = () => {
    clearTimeout(watchdog); detach(); if (closed) return;
    report('offline'); clearTimeout(timer);
    timer = setTimeout(connect, Math.min(30000, 1500 * 2 ** Math.min(attempt++, 4)));
  };
  const arm = ms => { clearTimeout(watchdog); watchdog = setTimeout(retry, ms); };
  const connect = () => {
    if (closed) return;
    report('connecting');
    try { ws = new WS(`${v.ws[attempt % v.ws.length]}?streams=${stream}`); } catch { return retry(); }
    arm(firstMs);
    ws.onmessage = ev => {
      let m; try { m = JSON.parse(ev.data); } catch { return; }
      const d = m.data || m, k = d && d.k;
      if (!k || d.e !== 'kline' || String(k.s || d.s).toUpperCase() !== symbol) return;
      const bar = { t: Number(k.t), o: Number(k.o), h: Number(k.h), l: Number(k.l), c: Number(k.c), v: Number(k.v) };
      if (!Number.isFinite(bar.t) || !(bar.c > 0) || bar.h < bar.l) return;
      attempt = 0; arm(silenceMs); report('live'); onBar(bar, !!k.x);
    };
    ws.onclose = () => { if (!closed) retry(); };
    ws.onerror = () => { /* opaque in browsers; onclose retries */ };
  };
  connect();
  return () => { closed = true; clearTimeout(timer); clearTimeout(watchdog); detach(); };
}
