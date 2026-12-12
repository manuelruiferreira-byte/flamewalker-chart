// Indicators for Flamewalker Chart Community Edition. Ported from the Flamewalker Chart (behaviour preserved):
// simple and seeded exponential moving averages, Wilder RSI, confirmed pivots, regular RSI divergences, ATR,
// and the 369 relationship (9 and 55 against 369). Pure functions on closed candles: no look-ahead, no DOM.

export const MA_PERIODS = [9, 55, 369];

/** Bars an EMA of period n needs before its seed has decayed below 0.1% (the chart hides it until then). */
export const requiredMAHistory = n => n + Math.ceil(Math.log(0.001) / Math.log1p(-2 / (n + 1)));

export function smaValues(values, n) {
  const a = Array(values.length).fill(null); let total = 0;
  for (let i = 0; i < values.length; i++) {
    total += values[i]; if (i >= n) total -= values[i - n];
    if (i >= n - 1) a[i] = total / n;
  }
  return a;
}

/** EMA seeded with the SMA of the first n values; values before the warm-up is complete are null. */
export function seededEMA(values, n) {
  const a = Array(values.length).fill(null); if (values.length < n) return a;
  let v = 0; for (let i = 0; i < n; i++) v += values[i]; v /= n;
  a[n - 1] = v; const k = 2 / (n + 1);
  for (let i = n; i < values.length; i++) { v += k * (values[i] - v); a[i] = v; }
  const ready = requiredMAHistory(n);
  for (let i = 0; i < Math.min(values.length, ready - 1); i++) a[i] = null;
  return a;
}

export function wilderRSI(closes, n = 14) {
  const out = Array(closes.length).fill(null); if (closes.length <= n) return out;
  let gain = 0, loss = 0;
  for (let i = 1; i <= n; i++) { const d = closes[i] - closes[i - 1]; gain += Math.max(0, d); loss += Math.max(0, -d); }
  gain /= n; loss /= n;
  const value = () => loss === 0 ? (gain === 0 ? 50 : 100) : 100 - 100 / (1 + gain / loss);
  out[n] = value();
  for (let i = n + 1; i < closes.length; i++) {
    const d = closes[i] - closes[i - 1]; gain = (gain * (n - 1) + Math.max(0, d)) / n; loss = (loss * (n - 1) + Math.max(0, -d)) / n;
    out[i] = value();
  }
  return out;
}

/** Wilder ATR. */
export function atr(b, n = 14) {
  const out = Array(b.length).fill(null); if (b.length <= n) return out;
  const tr = i => i ? Math.max(b[i].h - b[i].l, Math.abs(b[i].h - b[i - 1].c), Math.abs(b[i].l - b[i - 1].c)) : b[0].h - b[0].l;
  let v = 0; for (let i = 1; i <= n; i++) v += tr(i); v /= n; out[n] = v;
  for (let i = n + 1; i < b.length; i++) { v = (v * (n - 1) + tr(i)) / n; out[i] = v; }
  return out;
}

/** Swing highs and lows confirmed by `span` bars on each side (never the forming bar). */
export function confirmedPivots(b, span = 3) {
  const hi = [], lo = [];
  for (let i = span; i < b.length - span - 1; i++) {
    let h = true, l = true;
    for (let j = i - span; j <= i + span; j++) {
      if (j === i) continue;
      if (b[j].h >= b[i].h) h = false;
      if (b[j].l <= b[i].l) l = false;
      if (!h && !l) break;
    }
    if (h) hi.push(i); if (l) lo.push(i);
  }
  return { hi, lo };
}

/** Regular divergences between price pivots and RSI; each is known only `span` bars after its second pivot. */
export function regularDivergences(b, rsi, span = 3) {
  const piv = confirmedPivots(b, span), out = [];
  for (const [indices, side, dir] of [[piv.lo, 'l', 'bull'], [piv.hi, 'h', 'bear']]) {
    for (let z = 1; z < indices.length; z++) {
      const a = indices[z - 1], c = indices[z];
      if (c - a > 90 || rsi[a] === null || rsi[c] === null) continue;
      if (dir === 'bull' && b[c][side] < b[a][side] && rsi[c] > rsi[a] + 2 ||
          dir === 'bear' && b[c][side] > b[a][side] && rsi[c] < rsi[a] - 2) out.push({ a, c, dir, confirmedAt: c + span });
    }
  }
  return out.sort((x, y) => x.c - y.c).slice(-48);
}

/** Moving averages for the chart: SMA and EMA for 9, 55 and 369. */
export function movingAverages(bars) {
  const closes = bars.map(x => x.c), out = {};
  for (const n of MA_PERIODS) { out['SMA' + n] = smaValues(closes, n); out['EMA' + n] = seededEMA(closes, n); }
  return out;
}

/**
 * The 369 relationship (owner research hypothesis, not a forecast): closed-candle crossings of the 9 and 55
 * averages through the 369 average, and how far price stands from 369 in percent and in ATR units.
 * kind: 'EMA' or 'SMA'. Returns { crosses: [{i, fast, dir}], distance: {pct, atr} | null, ready }.
 */
export function relation369(bars, ma, kind = 'EMA', atrValues = atr(bars)) {
  const slow = ma[kind + '369'], crosses = [];
  for (const fast of [9, 55]) {
    const f = ma[kind + fast];
    for (let i = 1; i < bars.length; i++) {
      if ([f[i], f[i - 1], slow[i], slow[i - 1]].some(v => v === null)) continue;
      const before = f[i - 1] - slow[i - 1], now = f[i] - slow[i];
      if (before <= 0 && now > 0) crosses.push({ i, fast, dir: 1 });
      else if (before >= 0 && now < 0) crosses.push({ i, fast, dir: -1 });
    }
  }
  crosses.sort((a, b) => a.i - b.i);
  const last = bars.length - 1, s = slow[last], a = atrValues[last];
  const distance = s === null || last < 0 ? null : { pct: (bars[last].c - s) / s * 100, atr: a ? (bars[last].c - s) / a : null };
  return { crosses, distance, ready: s !== null };
}
