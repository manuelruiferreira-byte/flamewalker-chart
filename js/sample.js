// Synthetic sample candles for offline use and first launch without a network. Generated, not market data:
// the app labels them "Sample data (synthetic)" everywhere they appear.

function rng(seed) { let s = seed >>> 0; return () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296); }

/** Deterministic random walk with trending and ranging regimes and volatility clustering. */
export function sampleBars({ n = 2000, tfMs = 864e5, start = 100, seed = 369, end = Date.UTC(2026, 11, 1) } = {}) {
  const r = rng(seed), gauss = () => { let u = 0, v = 0; while (!u) u = r(); while (!v) v = r(); return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v); };
  const bars = []; let price = start, vol = 0.02, drift = 0, regime = 0;
  for (let i = 0; i < n; i++) {
    if (--regime <= 0) { regime = 60 + Math.floor(r() * 220); drift = (r() - 0.45) * 0.004; }
    vol = Math.max(0.006, Math.min(0.06, vol * (0.94 + 0.12 * r()) + 0.0008 * gauss()));
    const o = price, c = Math.max(0.01, o * Math.exp(drift + vol * gauss()));
    const h = Math.max(o, c) * (1 + Math.abs(gauss()) * vol * 0.6), l = Math.min(o, c) * (1 - Math.abs(gauss()) * vol * 0.6);
    bars.push({ t: end - (n - 1 - i) * tfMs, o, h, l, c, v: Math.round(1000 + r() * 9000) });
    price = c;
  }
  return bars;
}
