import test from 'node:test';
import assert from 'node:assert/strict';
import { smaValues, seededEMA, requiredMAHistory, wilderRSI, atr, relation369, movingAverages, regularDivergences } from '../js/indicators.js';
import { zigzag, autoCountFromBars, analyze, DISCLAIMER, waveLabels } from '../js/elliott.js';
import { detect } from '../js/patterns.js';
import { sampleBars } from '../js/sample.js';

const series = (closes) => closes.map((c, i) => ({ t: i * 864e5, o: c, h: c * 1.01, l: c * 0.99, c, v: 1 }));

test('SMA matches a direct average; seeded EMA hides its warm-up', () => {
  const v = Array.from({ length: 40 }, (_, i) => i + 1), s = smaValues(v, 9);
  assert.equal(s[7], null); assert.equal(s[8], 5); assert.equal(s[39], 36);
  const e = seededEMA(Array.from({ length: 2000 }, (_, i) => 100 + i), 369);
  assert.equal(requiredMAHistory(369), 1644);
  assert.equal(e[1642], null); assert.ok(Number.isFinite(e[1643]));
});

test('RSI stays within 0..100 and is 100 on a pure rise', () => {
  const up = wilderRSI(Array.from({ length: 50 }, (_, i) => 10 + i));
  assert.equal(up[49], 100);
  const r = wilderRSI(sampleBars({ n: 600 }).map(b => b.c)).filter(x => x !== null);
  assert.ok(r.every(x => x >= 0 && x <= 100));
});

test('369 relationship: a 9 average crossing 369 on a closed candle is found, with distance in % and ATR', () => {
  // long decline then a sharp rally so EMA9 and EMA55 cross EMA369 upwards
  const closes = [...Array.from({ length: 1800 }, (_, i) => 200 - i * 0.05), ...Array.from({ length: 200 }, (_, i) => 110 + i * 1.2)];
  const b = series(closes), ma = movingAverages(b), rel = relation369(b, ma, 'EMA', atr(b));
  assert.ok(rel.ready);
  const up9 = rel.crosses.find(c => c.fast === 9 && c.dir === 1), up55 = rel.crosses.find(c => c.fast === 55 && c.dir === 1);
  assert.ok(up9 && up55 && up9.i < up55.i, 'EMA9 crosses 369 before EMA55');
  assert.ok(rel.distance.pct > 0 && rel.distance.atr > 0);
});

test('No look-ahead: crossings and divergences on a prefix never change when later candles arrive', () => {
  const b = sampleBars({ n: 2200, seed: 7 });
  const a = relation369(b.slice(0, 2000), movingAverages(b.slice(0, 2000)));
  const full = relation369(b, movingAverages(b));
  assert.deepEqual(full.crosses.filter(c => c.i < 2000), a.crosses);
  const rsi = wilderRSI(b.map(x => x.c));
  const d1 = regularDivergences(b.slice(0, 2000), rsi.slice(0, 2000)), d2 = regularDivergences(b, rsi).filter(d => d.confirmedAt < 1996);
  for (const d of d2) assert.ok(d1.some(x => x.a === d.a && x.c === d.c), 'a confirmed divergence was not visible earlier');
});

test('Elliott: zigzag alternates; counts are labelled interpretations with rules and targets', () => {
  const b = sampleBars({ n: 1500, seed: 11 }), z = zigzag(b, 0.08);
  for (let k = 2; k < z.length; k++) assert.notEqual(Math.sign(z[k].p - z[k - 1].p), Math.sign(z[k - 1].p - z[k - 2].p));
  const c = autoCountFromBars(b);
  assert.equal(c.interpretation, true); assert.equal(c.disclaimer, DISCLAIMER);
  assert.match(DISCLAIMER, /interpretations/); assert.match(DISCLAIMER, /not forecasts or guarantees/);
  assert.ok(c.pts.length >= 2 && c.quality);
  const r = analyze([{ p: 100 }, { p: 120 }, { p: 108 }]);
  assert.deepEqual(r.targets.map(t => t.label), ['W3 1×W1', 'W3 1.618×W1', 'W3 2.618×W1']);
  assert.equal(r.inval, 100);
  assert.deepEqual(waveLabels(9), ['0', '1', '2', '3', '4', '5', 'A', 'B', 'C']);
});

test('Patterns: a clean double top is found from swing points; no trade metrics are reported', () => {
  const closes = [];
  const leg = (a, z, n) => { for (let i = 0; i < n; i++) closes.push(a + (z - a) * (i / n)); };
  leg(100, 100, 30); leg(100, 140, 25); leg(140, 118, 20); leg(118, 140, 20); leg(140, 112, 25); leg(112, 108, 10);
  const b = closes.map((c, i) => ({ t: i, o: c, h: c + 0.5, l: c - 0.5, c, v: 1 }));
  const z = zigzag(b, 0.1).filter(q => !q.tent).map(q => ({ i: q.i, p: q.p, at: q.at }));
  const found = detect(b, z, { developing: true });
  const dt = found.find(p => p.type === 'DOUBLE_TOP');
  assert.ok(dt, 'double top found: ' + found.map(p => p.type).join(','));
  assert.equal(dt.rr, undefined);
});
