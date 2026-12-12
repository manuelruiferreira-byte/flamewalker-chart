// Canvas chart for Flamewalker Chart Community Edition: candles, volume, the 9/55/369 averages, Elliott count,
// targets, patterns, 369 crossings, RSI divergences and read-only signals. Restrained by design: one hero line
// (369), quiet grid, labels that never overlap the price tag.
import { formatPrice, priceDecimals, timeLabel } from './format.js';
import { waveLabels } from './elliott.js';

const FONT = 'ui-sans-serif, system-ui, -apple-system, "Segoe UI", Roboto, "Helvetica Neue", Arial, sans-serif';
export const THEME = {
  bg: '#0b0e14', grid: 'rgba(255,255,255,0.045)', axis: '#8a93a6', axisLine: 'rgba(255,255,255,0.08)', text: '#e7eaf0',
  up: '#26c6a0', down: '#ef5b6c', upVol: 'rgba(38,198,160,0.22)', downVol: 'rgba(239,91,108,0.22)',
  ma: { 9: '#6ea8ff', 55: '#b48cff', 369: '#f2b544' }, count: '#e7eaf0', pill: '#1b2232', target: '#5ccfd0', inval: '#ef5b6c',
  pattern: '#9aa4b8', bull: '#26c6a0', bear: '#ef5b6c', cross: 'rgba(231,234,240,0.35)', rsi: '#c7b7ff', dim: '#5d6578',
};

export function createChart(canvas, { onCrosshair = () => {}, onNeedOlder = () => {}, theme = THEME } = {}) {
  const ctx = canvas.getContext('2d');
  let W = 0, H = 0, dpr = 1, bars = [], tf = '1d', ov = {}, spacing = 8, right = null, cross = null, dirtyFlag = false;
  const AXIS_W = () => (W < 520 ? 58 : 70), AXIS_H = 22;
  const pointers = new Map(); let pinch = null, drag = null, lastTap = 0;

  const plot = () => {
    const rsi = ov.rsi && ov.rsiVisible, bottom = H - AXIS_H, rsiH = rsi ? Math.round((bottom - 8) * 0.2) : 0;
    return { x0: 0, x1: W - AXIS_W(), y0: 10, y1: bottom - rsiH - (rsi ? 8 : 0), rsi: rsi ? { y0: bottom - rsiH, y1: bottom - 4 } : null };
  };
  const lastIndex = () => bars.length - 1;
  const rightEdge = () => (right === null ? lastIndex() + Math.max(3, Math.round((plot().x1 * 0.08) / spacing)) : right);
  const xOf = i => plot().x1 - (rightEdge() - i) * spacing;
  const iOf = x => Math.round(rightEdge() - (plot().x1 - x) / spacing);

  function visibleRange() {
    const p = plot(), first = Math.max(0, Math.floor(rightEdge() - p.x1 / spacing)), last = Math.min(lastIndex(), Math.ceil(rightEdge()));
    return [first, last];
  }
  function priceRange(first, last) {
    let lo = Infinity, hi = -Infinity;
    for (let i = first; i <= last; i++) { const b = bars[i]; if (b.l < lo) lo = b.l; if (b.h > hi) hi = b.h; }
    if (!Number.isFinite(lo)) return [0, 1];
    // keep visible averages (the 369 above all) in view when they sit near the candles
    const reach = (hi - lo) * 0.35;
    if (ov.ma && ov.maVisible) for (const [k, on] of Object.entries(ov.maVisible)) {
      if (!on) continue; const v = ov.ma[k];
      for (let i = first; i <= last; i++) { const x = v[i]; if (x == null) continue; if (x < lo && x > lo - reach) lo = x; if (x > hi && x < hi + reach) hi = x; }
    }
    const pad = (hi - lo) * 0.08 || hi * 0.01;
    return [lo - pad, hi + pad];
  }

  function resize() {
    const r = canvas.getBoundingClientRect(); dpr = Math.min(3, window.devicePixelRatio || 1);
    W = Math.max(1, Math.round(r.width)); H = Math.max(1, Math.round(r.height));
    canvas.width = Math.round(W * dpr); canvas.height = Math.round(H * dpr);
    if (W < 520 && spacing === 8) spacing = 6;
    dirty();
  }
  function dirty() { if (!dirtyFlag) { dirtyFlag = true; requestAnimationFrame(() => { dirtyFlag = false; draw(); }); } }

  function draw() {
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.fillStyle = theme.bg; ctx.fillRect(0, 0, W, H);
    if (!bars.length) return;
    const p = plot(), [first, last] = visibleRange(), [lo, hi] = priceRange(first, last);
    const yOf = v => p.y1 - (v - lo) / (hi - lo) * (p.y1 - p.y0), dec = priceDecimals(bars[lastIndex()].c);
    ctx.save(); ctx.beginPath(); ctx.rect(p.x0, 0, p.x1, H); ctx.clip();

    // grid and price ticks
    const ticks = niceTicks(lo, hi, Math.max(3, Math.floor((p.y1 - p.y0) / 64)));
    ctx.strokeStyle = theme.grid; ctx.lineWidth = 1;
    for (const t of ticks) { const y = Math.round(yOf(t)) + 0.5; ctx.beginPath(); ctx.moveTo(p.x0, y); ctx.lineTo(p.x1, y); ctx.stroke(); }
    const tStep = Math.max(1, Math.round(110 / spacing));
    for (let i = first - (first % tStep); i <= last; i += tStep) { const x = Math.round(xOf(i)) + 0.5; ctx.beginPath(); ctx.moveTo(x, p.y0); ctx.lineTo(x, p.rsi ? p.rsi.y1 : p.y1); ctx.stroke(); }

    // volume (bottom 16% of the price pane)
    let vmax = 0; for (let i = first; i <= last; i++) vmax = Math.max(vmax, bars[i].v || 0);
    const bw = Math.max(1, spacing * 0.68);
    if (vmax > 0 && ov.volumeVisible !== false) {
      const vh = (p.y1 - p.y0) * 0.16;
      for (let i = first; i <= last; i++) { const b = bars[i], h = (b.v / vmax) * vh; ctx.fillStyle = b.c >= b.o ? theme.upVol : theme.downVol; ctx.fillRect(xOf(i) - bw / 2, p.y1 - h, bw, h); }
    }

    // moving averages: 369 is the hero line
    for (const key of ['SMA9', 'SMA55', 'SMA369', 'EMA9', 'EMA55', 'EMA369']) {
      if (!ov.ma || !ov.maVisible || !ov.maVisible[key]) continue;
      const vals = ov.ma[key], n = Number(key.slice(3));
      ctx.strokeStyle = theme.ma[n]; ctx.lineWidth = n === 369 ? 2 : 1.25; ctx.globalAlpha = n === 369 ? 0.95 : 0.8;
      ctx.setLineDash(key.startsWith('SMA') ? [5, 4] : []);
      ctx.beginPath(); let on = false;
      for (let i = Math.max(0, first - 1); i <= Math.min(last + 1, lastIndex()); i++) {
        const v = vals[i]; if (v === null || v === undefined) { on = false; continue; }
        const x = xOf(i), y = yOf(v); if (on) ctx.lineTo(x, y); else { ctx.moveTo(x, y); on = true; }
      }
      ctx.stroke(); ctx.setLineDash([]); ctx.globalAlpha = 1;
    }

    // candles
    for (let i = first; i <= last; i++) {
      const b = bars[i], x = xOf(i), up = b.c >= b.o, col = up ? theme.up : theme.down;
      ctx.strokeStyle = col; ctx.fillStyle = col; ctx.lineWidth = 1;
      ctx.beginPath(); ctx.moveTo(Math.round(x) + 0.5, yOf(b.h)); ctx.lineTo(Math.round(x) + 0.5, yOf(b.l)); ctx.stroke();
      const yo = yOf(b.o), yc = yOf(b.c), top = Math.min(yo, yc), hgt = Math.max(1, Math.abs(yc - yo));
      if (bw >= 3) ctx.fillRect(x - bw / 2, top, bw, hgt); else ctx.fillRect(Math.round(x), top, 1, hgt);
    }

    // patterns (thin lines, name at the last point)
    if (ov.patternsVisible) for (const pt of ov.patterns || []) {
      ctx.strokeStyle = theme.pattern; ctx.globalAlpha = 0.75; ctx.lineWidth = 1;
      for (const ln of pt.lines || []) { ctx.beginPath(); ctx.moveTo(xOf(ln.i1), yOf(ln.p1)); ctx.lineTo(xOf(Math.max(ln.i2, pt.points[pt.points.length - 1].i)), yOf(ln.p1 + (ln.p2 - ln.p1) * (Math.max(ln.i2, pt.points[pt.points.length - 1].i) - ln.i1) / Math.max(1, ln.i2 - ln.i1))); ctx.stroke(); }
      ctx.globalAlpha = 1;
      const lp = pt.points[pt.points.length - 1];
      label(ctx, `${pt.name} · ${pt.status.toLowerCase()}`, xOf(lp.i), yOf(lp.p) + (pt.dir >= 0 ? 16 : -16), theme.pattern, 'rgba(11,14,20,0.8)', 10);
    }

    // RSI divergences on price
    if (ov.divergencesVisible) for (const d of ov.divergences || []) {
      if (d.c < first || d.a > last) continue;
      const side = d.dir === 'bull' ? 'l' : 'h';
      ctx.strokeStyle = d.dir === 'bull' ? theme.bull : theme.bear; ctx.lineWidth = 1.25; ctx.globalAlpha = 0.85;
      ctx.beginPath(); ctx.moveTo(xOf(d.a), yOf(bars[d.a][side])); ctx.lineTo(xOf(d.c), yOf(bars[d.c][side])); ctx.stroke(); ctx.globalAlpha = 1;
    }

    // 369 crossings: small diamonds on the 369 line
    if (ov.crossesVisible && ov.ma) for (const c of ov.crosses || []) {
      if (c.i < first || c.i > last) continue;
      const v = ov.ma[(ov.maKind || 'EMA') + '369'][c.i]; if (v === null) continue;
      diamond(ctx, xOf(c.i), yOf(v), c.fast === 55 ? 5 : 3.5, c.dir > 0 ? theme.bull : theme.bear);
    }

    // Elliott count: thin path, wave labels in pills, targets as quiet dashed lines with right-edge labels
    const rightLabels = [];
    if (ov.count && ov.countVisible && ov.count.pts && ov.count.pts.length >= 2) {
      const pts = ov.count.pts, labels = waveLabels(pts.length);
      ctx.strokeStyle = theme.count; ctx.globalAlpha = 0.7; ctx.lineWidth = 1.4; ctx.setLineDash(ov.count.lowConfidence ? [4, 3] : []);
      ctx.beginPath(); pts.forEach((q, k) => (k ? ctx.lineTo(xOf(q.i), yOf(q.p)) : ctx.moveTo(xOf(q.i), yOf(q.p)))); ctx.stroke(); ctx.setLineDash([]); ctx.globalAlpha = 1;
      pts.forEach((q, k) => {
        const isHigh = k > 0 ? q.p > pts[k - 1].p : q.p > pts[k + 1].p;
        label(ctx, labels[k], xOf(q.i), yOf(q.p) + (isHigh ? -14 : 14), theme.count, theme.pill, 11, true);
      });
      if (ov.targetsVisible && ov.count.res) {
        const x0 = xOf(pts[pts.length - 1].i);
        for (const t of ov.count.res.targets.slice(0, 4)) rightLabels.push({ y: yOf(t.price), price: t.price, text: t.label, color: theme.target, x0 });
        if (ov.count.res.inval != null) rightLabels.push({ y: yOf(ov.count.res.inval), price: ov.count.res.inval, text: 'invalidation', color: theme.inval, x0 });
      }
    }
    // pattern targets
    if (ov.patternsVisible) for (const pt of (ov.patterns || []).slice(0, 2)) if (pt.target != null && pt.status !== 'FAILED') rightLabels.push({ y: yOf(pt.target), price: pt.target, text: pt.name + ' target', color: theme.pattern, x0: xOf(pt.points[pt.points.length - 1].i) });
    drawRightLabels(rightLabels, p, dec, lo, hi);

    // read-only signals: triangles at their candle, faded when the feed is stale
    if (ov.signalsVisible) for (const s of ov.signals || []) {
      const i = indexAtTime(s.time); if (i < first || i > last) continue;
      const b = bars[i], up = s.direction > 0, y = up ? yOf(b.l) + 12 : yOf(b.h) - 12;
      ctx.globalAlpha = ov.signalsStale ? 0.45 : 1; tri(ctx, xOf(i), y, up, up ? theme.bull : theme.bear); ctx.globalAlpha = 1;
    }
    ctx.restore();

    // RSI pane
    if (p.rsi && ov.rsi) {
      const r = p.rsi, yR = v => r.y1 - v / 100 * (r.y1 - r.y0);
      ctx.strokeStyle = theme.axisLine; ctx.beginPath(); ctx.moveTo(0, r.y0 - 4.5); ctx.lineTo(p.x1, r.y0 - 4.5); ctx.stroke();
      ctx.fillStyle = 'rgba(199,183,255,0.06)'; ctx.fillRect(0, yR(70), p.x1, yR(30) - yR(70));
      ctx.strokeStyle = theme.rsi; ctx.lineWidth = 1.25; ctx.beginPath(); let on = false;
      for (let i = first; i <= last; i++) { const v = ov.rsi[i]; if (v === null) { on = false; continue; } const x = xOf(i), y = yR(v); if (on) ctx.lineTo(x, y); else { ctx.moveTo(x, y); on = true; } }
      ctx.stroke();
      ctx.fillStyle = theme.axis; ctx.font = `500 10px ${FONT}`; ctx.textAlign = 'left'; ctx.textBaseline = 'top';
      ctx.fillText('RSI 14' + (ov.rsi[lastIndex()] != null ? '  ' + ov.rsi[lastIndex()].toFixed(1) : ''), 8, r.y0);
    }

    // price axis
    ctx.fillStyle = theme.bg; ctx.fillRect(p.x1, 0, W - p.x1, H);
    ctx.strokeStyle = theme.axisLine; ctx.beginPath(); ctx.moveTo(p.x1 + 0.5, 0); ctx.lineTo(p.x1 + 0.5, H - AXIS_H); ctx.stroke();
    ctx.fillStyle = theme.axis; ctx.font = `500 11px ${FONT}`; ctx.textAlign = 'left'; ctx.textBaseline = 'middle';
    // tick labels give way to the last-price tag, which is drawn later and must stay readable
    const tagAt = Math.max(p.y0 + 9, Math.min(p.y1 - 9, yOf(bars[lastIndex()].c)));
    for (const t of ticks) { const y = yOf(t); if (y > p.y0 + 6 && y < p.y1 - 6 && Math.abs(y - tagAt) > 13) ctx.fillText(formatPrice(t, dec), p.x1 + 8, y); }
    // time axis
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    for (let i = first - (first % tStep); i <= last; i += tStep) if (i >= 0 && bars[i]) { const x = xOf(i); if (x > 30 && x < p.x1 - 30) ctx.fillText(timeLabel(bars[i].t, tf), x, H - AXIS_H / 2); }

    // last price line and tag (never covered: drawn last)
    const lb = bars[lastIndex()], ly = yOf(lb.c), lcol = lb.c >= (ov.prevClose ?? lb.o) ? theme.up : theme.down;
    if (ly >= p.y0 && ly <= p.y1) {
      ctx.strokeStyle = lcol; ctx.globalAlpha = 0.6; ctx.setLineDash([2, 3]); ctx.beginPath(); ctx.moveTo(0, Math.round(ly) + 0.5); ctx.lineTo(p.x1, Math.round(ly) + 0.5); ctx.stroke(); ctx.setLineDash([]); ctx.globalAlpha = 1;
    }
    const tagY = Math.max(p.y0 + 9, Math.min(p.y1 - 9, ly));
    ctx.fillStyle = lcol; roundRect(ctx, p.x1 + 2, tagY - 10, W - p.x1 - 4, 20, 4); ctx.fill();
    ctx.fillStyle = '#081016'; ctx.font = `600 11px ${FONT}`; ctx.textAlign = 'left'; ctx.fillText(formatPrice(lb.c, dec), p.x1 + 7, tagY);

    // crosshair
    if (cross) {
      const i = Math.max(first, Math.min(last, iOf(cross.x))), x = xOf(i);
      ctx.strokeStyle = theme.cross; ctx.setLineDash([3, 3]); ctx.lineWidth = 1;
      ctx.beginPath(); ctx.moveTo(Math.round(x) + 0.5, 0); ctx.lineTo(Math.round(x) + 0.5, H - AXIS_H); ctx.stroke();
      if (cross.y > p.y0 && cross.y < p.y1) { ctx.beginPath(); ctx.moveTo(0, Math.round(cross.y) + 0.5); ctx.lineTo(p.x1, Math.round(cross.y) + 0.5); ctx.stroke(); }
      ctx.setLineDash([]);
      if (cross.y > p.y0 && cross.y < p.y1) {
        const v = lo + (p.y1 - cross.y) / (p.y1 - p.y0) * (hi - lo);
        ctx.fillStyle = '#2a3346'; roundRect(ctx, p.x1 + 2, cross.y - 10, W - p.x1 - 4, 20, 4); ctx.fill();
        ctx.fillStyle = theme.text; ctx.font = `500 11px ${FONT}`; ctx.textAlign = 'left'; ctx.fillText(formatPrice(v, dec), p.x1 + 7, cross.y);
      }
      onCrosshair(bars[i] ? { bar: bars[i], index: i } : null);
    }
  }

  function drawRightLabels(items, p, dec, lo, hi) {
    if (!items.length) return;
    // narrow charts keep the level and drop the reference leg ("A 61.8% of 0→5" becomes "A 61.8%")
    const narrow = p.x1 < 560, txt = t => (narrow ? t.text.replace(/ of \S+$/, '') : t.text);
    const minGap = 17, inside = items.filter(t => t.y > p.y0 + 8 && t.y < p.y1 - 8).sort((a, b) => a.y - b.y);
    // off-screen levels: stacked edge markers with an arrow, at most three per edge
    // the three nearest on each side, stacked in price order (highest at the top), like the axis itself
    const above = items.filter(t => t.y <= p.y0 + 8).sort((a, b) => b.y - a.y).slice(0, 3).sort((a, b) => a.y - b.y);
    const below = items.filter(t => t.y >= p.y1 - 8).sort((a, b) => a.y - b.y).slice(0, 3).sort((a, b) => b.y - a.y);
    above.forEach((t, k) => label(ctx, `↑ ${txt(t)}  ${formatPrice(t.price, dec)}`, p.x1 - 6, p.y0 + 10 + k * minGap, t.color, 'rgba(11,14,20,0.85)', 10, false, 'right'));
    below.forEach((t, k) => label(ctx, `↓ ${txt(t)}  ${formatPrice(t.price, dec)}`, p.x1 - 6, p.y1 - 10 - k * minGap, t.color, 'rgba(11,14,20,0.85)', 10, false, 'right'));
    // spread on-screen labels so none overlap each other or the edge markers
    let prev = p.y0 + 10 + (above.length - 1) * minGap;
    for (const t of inside) { t.ly = Math.max(t.y, prev + minGap); prev = t.ly; }
    for (const t of inside) {
      ctx.strokeStyle = t.color; ctx.globalAlpha = 0.55; ctx.setLineDash([4, 4]); ctx.lineWidth = 1;
      ctx.beginPath(); ctx.moveTo(Math.max(0, t.x0), Math.round(t.y) + 0.5); ctx.lineTo(p.x1, Math.round(t.y) + 0.5); ctx.stroke(); ctx.setLineDash([]); ctx.globalAlpha = 1;
      label(ctx, `${txt(t)}  ${formatPrice(t.price, dec)}`, p.x1 - 6, t.ly, t.color, 'rgba(11,14,20,0.82)', 10, false, 'right');
    }
  }

  function indexAtTime(t) {
    let a = 0, b = bars.length - 1; if (b < 0 || t < bars[0].t) return -1;
    while (a < b) { const m = (a + b + 1) >> 1; if (bars[m].t <= t) a = m; else b = m - 1; }
    return a;
  }

  // ---- interaction
  const clampRight = () => { if (right !== null) right = Math.max(10, Math.min(lastIndex() + 40, right)); if (right !== null && right >= lastIndex() + 2) right = null; };
  function zoomAt(x, factor) {
    const before = rightEdge() - (plot().x1 - x) / spacing;
    spacing = Math.max(1.5, Math.min(48, spacing * factor));
    right = before + (plot().x1 - x) / spacing; clampRight(); maybeOlder(); dirty();
  }
  function panBy(dx) { right = rightEdge() - dx / spacing; clampRight(); maybeOlder(); dirty(); }
  function maybeOlder() { if (visibleRange()[0] < 60) onNeedOlder(); }
  const local = e => { const r = canvas.getBoundingClientRect(); return { x: e.clientX - r.left, y: e.clientY - r.top }; };
  canvas.addEventListener('wheel', e => { e.preventDefault(); const { x } = local(e); if (e.ctrlKey || Math.abs(e.deltaY) > Math.abs(e.deltaX)) zoomAt(x, Math.exp(-e.deltaY * 0.0016)); else panBy(-e.deltaX); }, { passive: false });
  canvas.addEventListener('pointerdown', e => {
    canvas.setPointerCapture(e.pointerId); pointers.set(e.pointerId, local(e));
    if (pointers.size === 2) { const [a, b] = [...pointers.values()]; pinch = { d: Math.hypot(a.x - b.x, a.y - b.y), s: spacing, mid: (a.x + b.x) / 2 }; drag = null; }
    else drag = { x: local(e).x, moved: false, type: e.pointerType };
  });
  canvas.addEventListener('pointermove', e => {
    const pt = local(e);
    if (pointers.has(e.pointerId)) pointers.set(e.pointerId, pt);
    if (pinch && pointers.size === 2) { const [a, b] = [...pointers.values()], d = Math.hypot(a.x - b.x, a.y - b.y); if (pinch.d > 0) zoomAt(pinch.mid, (pinch.s * d / pinch.d) / spacing); return; }
    if (drag) { const dx = pt.x - drag.x; if (Math.abs(dx) > 3) drag.moved = true; if (drag.moved) { panBy(dx); drag.x = pt.x; if (drag.type !== 'mouse') cross = null; } }
    if (e.pointerType === 'mouse' && !drag) { cross = pt; dirty(); }
  });
  const end = e => {
    pointers.delete(e.pointerId); if (pointers.size < 2) pinch = null;
    if (drag && !drag.moved && e.type === 'pointerup') {
      const now = Date.now();
      if (now - lastTap < 300) { reset(); lastTap = 0; } else { lastTap = now; if (e.pointerType !== 'mouse') { cross = cross ? null : local(e); if (!cross) onCrosshair(null); dirty(); } }
    }
    drag = null;
  };
  canvas.addEventListener('pointerup', end); canvas.addEventListener('pointercancel', end);
  canvas.addEventListener('pointerleave', e => { if (e.pointerType === 'mouse') { cross = null; onCrosshair(null); dirty(); } });
  canvas.addEventListener('keydown', e => {
    if (e.key === 'ArrowLeft') panBy(spacing * 5); else if (e.key === 'ArrowRight') panBy(-spacing * 5);
    else if (e.key === '+' || e.key === '=') zoomAt(plot().x1 / 2, 1.2); else if (e.key === '-') zoomAt(plot().x1 / 2, 1 / 1.2);
    else if (e.key === '0' || e.key === 'Home') reset(); else return;
    e.preventDefault();
  });
  const ro = new ResizeObserver(resize); ro.observe(canvas);

  function reset() { right = null; spacing = W < 520 ? 6 : 8; dirty(); }
  function setData(newBars, opts = {}) {
    const prependedBy = opts.prepended || 0;
    bars = newBars; tf = opts.tf || tf;
    if (right !== null && prependedBy) right += prependedBy;
    if (opts.resetView) right = null;
    dirty();
  }
  return { setData, setOverlays(o) { ov = o; dirty(); }, resize, reset, dirty, destroy() { ro.disconnect(); } };
}

// ---- drawing helpers
function niceTicks(lo, hi, count) {
  const span = hi - lo; if (!(span > 0)) return [lo];
  const raw = span / count, mag = 10 ** Math.floor(Math.log10(raw)), norm = raw / mag;
  const step = (norm < 1.5 ? 1 : norm < 3 ? 2 : norm < 7 ? 5 : 10) * mag, out = [];
  for (let v = Math.ceil(lo / step) * step; v <= hi; v += step) out.push(+v.toPrecision(12));
  return out;
}
function roundRect(ctx, x, y, w, h, r) { ctx.beginPath(); ctx.moveTo(x + r, y); ctx.arcTo(x + w, y, x + w, y + h, r); ctx.arcTo(x + w, y + h, x, y + h, r); ctx.arcTo(x, y + h, x, y, r); ctx.arcTo(x, y, x + w, y, r); ctx.closePath(); }
function label(ctx, text, x, y, color, bg, size = 11, bold = false, align = 'center') {
  ctx.font = `${bold ? 700 : 500} ${size}px ${FONT}`; const w = ctx.measureText(text).width + 10, h = size + 7;
  const left = align === 'right' ? x - w : x - w / 2;
  ctx.fillStyle = bg; roundRect(ctx, left, y - h / 2, w, h, 4); ctx.fill();
  ctx.fillStyle = color; ctx.textAlign = 'left'; ctx.textBaseline = 'middle'; ctx.fillText(text, left + 5, y + 0.5);
}
function diamond(ctx, x, y, r, color) { ctx.fillStyle = color; ctx.strokeStyle = '#0b0e14'; ctx.lineWidth = 1.5; ctx.beginPath(); ctx.moveTo(x, y - r); ctx.lineTo(x + r, y); ctx.lineTo(x, y + r); ctx.lineTo(x - r, y); ctx.closePath(); ctx.fill(); ctx.stroke(); }
function tri(ctx, x, y, up, color) { ctx.fillStyle = color; ctx.beginPath(); if (up) { ctx.moveTo(x, y - 6); ctx.lineTo(x + 6, y + 5); ctx.lineTo(x - 6, y + 5); } else { ctx.moveTo(x, y + 6); ctx.lineTo(x + 6, y - 5); ctx.lineTo(x - 6, y - 5); } ctx.closePath(); ctx.fill(); }
