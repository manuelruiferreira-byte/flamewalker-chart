// Elliott wave counting for Flamewalker Chart Community Edition, ported from the Flamewalker Chart (rules and
// scoring preserved). A count is an INTERPRETATION of past swings, never a forecast: every result says so, and
// targets are conditional projections that stop applying once the invalidation level trades.

export const DISCLAIMER = 'Elliott counts and their targets are interpretations of past swings, not forecasts or guarantees.';

/** Percentage zigzag on highs/lows. Each pivot records `at`, the bar on which the reversal confirmed it. */
export function zigzag(b, dev) {
  const out = [], n = b.length; if (n < 3) return out;
  let dir = 0, hi = 0, lo = 0;
  for (let i = 1; i < n; i++) {
    const k = b[i];
    if (dir === 0) {
      if (k.h > b[hi].h) hi = i; if (k.l < b[lo].l) lo = i;
      if ((b[hi].h - b[lo].l) / b[lo].l >= dev) {
        if (hi > lo) { out.push({ i: lo, p: b[lo].l, at: i }); dir = 1; } else { out.push({ i: hi, p: b[hi].h, at: i }); dir = -1; }
      }
    } else if (dir === 1) {
      if (k.h >= b[hi].h) hi = i;
      else if ((b[hi].h - k.l) / b[hi].h >= dev) { out.push({ i: hi, p: b[hi].h, at: i }); dir = -1; lo = i; }
    } else {
      if (k.l <= b[lo].l) lo = i;
      else if ((k.h - b[lo].l) / b[lo].l >= dev) { out.push({ i: lo, p: b[lo].l, at: i }); dir = 1; hi = i; }
    }
  }
  if (dir === 1) out.push({ i: hi, p: b[hi].h, tent: true });
  else if (dir === -1) out.push({ i: lo, p: b[lo].l, tent: true });
  return out;
}

export function analyze(pts) {
  const n = pts.length, res = { rules: [], targets: [], zones: [], inval: null, bull: true, m: {} };
  if (n < 2) return res;
  const P = pts.map(x => x.p), s = P[1] > P[0] ? 1 : -1; res.bull = s > 0;
  const w1 = P[1] - P[0];
  const rule = (ok, t, soft) => res.rules.push({ ok, t, soft: !!soft });
  const T = (label, price) => res.targets.push({ label, price });
  const pct = r => `${+(r * 100).toFixed(1)}%`; // retracements read as percentages, extensions as multiples
  let alt = true; for (let k = 1; k < n; k++) { const d = P[k] - P[k - 1]; if (Math.sign(d) !== (k % 2 ? s : -s)) alt = false; }
  if (n >= 3 && !alt) rule(false, 'Points alternate high / low');
  if (n >= 3) { rule(s * (P[2] - P[0]) > 0, 'W2 holds above the start of W1'); res.m.r2 = -(P[2] - P[1]) / w1; }
  if (n >= 4) { rule(s * (P[3] - P[1]) > 0, 'W3 travels beyond the end of W1'); res.m.x3 = (P[3] - P[2]) / w1; }
  if (n >= 5) { rule(s * (P[4] - P[1]) > 0, 'W4 does not overlap W1'); res.m.r4 = -(P[4] - P[3]) / (P[3] - P[2]); }
  if (n >= 6) {
    const a1 = Math.abs(w1), a3 = Math.abs(P[3] - P[2]), a5 = Math.abs(P[5] - P[4]);
    rule(!(a3 < a1 && a3 < a5), 'W3 is not the shortest impulse wave');
    rule(s * (P[5] - P[3]) > 0, 'W5 exceeds W3 (otherwise truncated)', true);
    res.m.x5 = (P[5] - P[4]) / w1;
  }
  if (n >= 7) res.m.rA = -(P[6] - P[5]) / (P[5] - P[0]);
  if (n >= 8) res.m.rB = -(P[7] - P[6]) / (P[6] - P[5]);
  if (n >= 9) res.m.xC = (P[8] - P[7]) / (P[6] - P[5]);
  switch (n) {
    case 2: [0.382, 0.5, 0.618, 0.786].forEach(r => T('W2 ' + pct(r) + ' of W1', P[1] - w1 * r)); res.inval = P[0]; break;
    case 3: [1, 1.618, 2.618].forEach(k => T('W3 ' + k + '×W1', P[2] + w1 * k)); res.inval = P[0]; break;
    case 4: { const w3 = P[3] - P[2]; [0.236, 0.382, 0.5].forEach(r => T('W4 ' + pct(r) + ' of W3', P[3] - w3 * r)); res.inval = P[1]; break; }
    case 5: [0.618, 1, 1.618].forEach(k => T('W5 ' + k + '×W1', P[4] + w1 * k)); T('W5 0.618×(0→3)', P[4] + (P[3] - P[0]) * 0.618); res.inval = P[1]; break;
    case 6: { const im = P[5] - P[0]; [0.382, 0.5, 0.618].forEach(r => T('A ' + pct(r) + ' of 0→5', P[5] - im * r)); T('A at W4 low', P[4]); break; }
    case 7: { const wa = P[6] - P[5]; [0.5, 0.618, 0.786].forEach(r => T('B ' + pct(r) + ' of A', P[6] - wa * r)); res.inval = P[5]; break; }
    case 8: { const wa = P[6] - P[5]; [1, 1.272, 1.618].forEach(k => T('C ' + k + '×A', P[7] + wa * k)); break; }
  }
  // confluence: two different projections within 0.8% of each other
  const sorted = res.targets.slice().sort((a, b) => a.price - b.price);
  for (let k = 1; k < sorted.length; k++) { const a = sorted[k - 1].price, b = sorted[k].price; if (Math.abs(b - a) / Math.abs(a) < 0.008) res.zones.push([a, b]); }
  return res;
}

export const valid = r => r.rules.every(x => x.ok || x.soft);

function score(r, len) {
  const m = r.m; let s = 0;
  if (m.r2 != null) s += Math.abs(m.r2 - 0.618);
  if (m.x3 != null) s += Math.abs(m.x3 - 1.618) / 2;
  if (m.r4 != null) s += Math.abs(m.r4 - 0.382);
  if (len === 6 && m.x5 != null) s += Math.abs(m.x5 - 1) / 2;
  if (len === 5) s += 0.25;
  return s;
}

export function adaptiveZigzag(b) {
  if (b.length < 4) return { points: [], percent: 0 };
  let lo = 0.00004, hi = 0.60;
  const target = Math.max(12, Math.min(44, Math.round(b.length / 26)));
  for (let k = 0; k < 17; k++) { const mid = (lo + hi) / 2; if (zigzag(b, mid).length > target) lo = mid; else hi = mid; }
  const dev = (lo + hi) / 2;
  return { points: zigzag(b, dev), percent: dev * 100 };
}

function autoCount(piv, b) {
  const m = piv.length;
  if (m < 4 || !b.length) return null;
  const lastBar = b.length - 1, maxAge = Math.max(10, Math.min(64, Math.floor(b.length * 0.065)));
  let best = null;
  for (const len of [6, 5, 4]) {
    if (m < len) continue;
    for (let end = m - 1; end >= Math.max(len - 1, m - 3); end--) {
      const pts = piv.slice(end - len + 1, end + 1), r = analyze(pts);
      if (!valid(r)) continue;
      const finalPt = pts[pts.length - 1];
      if (finalPt.i == null || finalPt.i < 0) continue;
      const ageBars = lastBar - finalPt.i;
      if (ageBars > maxAge) continue;
      const mm = r.m || {};
      if (mm.r2 != null && (mm.r2 < 0.15 || mm.r2 > 0.95)) continue;
      if (mm.x3 != null && mm.x3 < 0.5) continue;
      if (mm.r4 != null && (mm.r4 < 0.10 || mm.r4 > 0.90)) continue;
      // A partial wave-3 or wave-4 hypothesis must survive price action after its last pivot.
      const s = pts[1].p > pts[0].p ? 1 : -1;
      if (len === 4) { const level = pts[1].p; if (b.slice(finalPt.i + 1).some(k => s > 0 ? k.l <= level : k.h >= level)) continue; }
      if (len === 5) { const level = pts[2].p; if (b.slice(finalPt.i + 1).some(k => s > 0 ? k.l <= level : k.h >= level)) continue; }
      const age = m - 1 - end;
      const sc = score(r, len) + age * 4 + (6 - len) * 2.4 + ageBars / maxAge * 3 + (finalPt.tent ? 0.7 : 0) + (len === 4 ? 1.2 : 0);
      if (!best || sc < best.sc) best = { sc, pts, len, end, ageBars };
    }
  }
  if (!best) return null;
  return { pts: best.pts.slice(), res: analyze(best.pts), quality: best.len === 6 ? 'candidate complete impulse' : 'provisional partial impulse', sc: best.sc, ageBars: best.ageBars };
}

/** The chart's automatic count: strict candidate first, then a working hypothesis, then a plain swing sketch. */
export function autoCountFromBars(b) {
  const base = Math.max(0.00004, Math.min(0.60, adaptiveZigzag(b).percent / 100 || 0.005));
  const factors = [1, 0.82, 1.18, 0.68, 1.42, 0.56, 1.72, 0.38, 2.10];
  let strict = null, working = null, raw = null;
  for (const f of factors) {
    const dev = Math.max(0.00004, Math.min(0.60, base * f)), piv = zigzag(b, dev);
    if (!raw || Math.abs(Math.log(f)) < raw.dist) raw = { pivots: piv, zzPercent: dev * 100, dist: Math.abs(Math.log(f)) };
    const cand = autoCount(piv, b);
    if (cand) {
      const rank = (cand.sc || 0) + Math.abs(Math.log(f)) * 0.6;
      if (!strict || rank < strict.rank) strict = { ...cand, pivots: piv, zzPercent: dev * 100, rank, lowConfidence: false };
    }
    for (const len of [6, 5, 4, 3, 2]) {
      if (piv.length < len) continue;
      const pts = piv.slice(-len), res = analyze(pts);
      if (!valid(res)) continue;
      const last = pts[pts.length - 1], age = Math.max(0, b.length - 1 - last.i);
      const rank = (6 - len) * 8 + Math.abs(Math.log(f)) * 5 + age / Math.max(1, b.length) * 4 + Math.min(5, score(res, len)) * 0.25;
      if (!working || rank < working.rank) working = { pts, res, pivots: piv, zzPercent: dev * 100, rank, lowConfidence: true, quality: 'working hypothesis · not confirmed', ageBars: age };
      break;
    }
  }
  const tag = r => ({ ...r, interpretation: true, disclaimer: DISCLAIMER });
  if (strict) return tag(strict);
  if (working) return tag(working);
  const piv = raw ? raw.pivots : [];
  if (piv.length >= 2) {
    const pts = piv.slice(-Math.min(4, piv.length));
    return tag({ pts, res: analyze(pts), pivots: piv, zzPercent: raw.zzPercent, lowConfidence: true, ruleConflict: true, quality: 'swing sketch · Elliott rules NOT satisfied' });
  }
  return tag({ pts: [], res: null, pivots: piv, zzPercent: raw ? raw.zzPercent : base * 100, lowConfidence: true, quality: 'insufficient swings for a wave sketch' });
}

/** Wave labels for a count of n points: 0..5 for an impulse, then A, B, C. */
export const waveLabels = n => ['0', '1', '2', '3', '4', '5', 'A', 'B', 'C'].slice(0, n);
