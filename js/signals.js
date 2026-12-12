// Read-only signals from an optional feed beside the app (same origin). Nothing ships with a feed configured:
// a self-hosted copy can place its own signals JSON next to index.html. Every signal shown carries its source
// and freshness. Signals are displayed, never acted on: there are no orders in this application.

export const STALE_AFTER_MS = 30 * 60000;

const num = x => (typeof x === 'number' && Number.isFinite(x) ? x : null);
const ms = x => { const t = Date.parse(x); return Number.isFinite(t) ? t : null; };
const dir = x => (/BULL|LONG|UP/i.test(String(x)) ? 1 : /BEAR|SHORT|DOWN/i.test(String(x)) ? -1 : 0);

/**
 * Parse a feed. Accepts the generic `fwce.signals.v1` schema and the Sentinel review schema
 * (`sentinel-flamewalker-review.v1`). Returns { ok, error?, source, generatedAt, quality, stale, items }.
 */
export function parseFeed(json, sourceName = 'Signals feed', now = Date.now()) {
  if (!json || typeof json !== 'object') return { ok: false, error: 'not JSON', items: [] };
  let generatedAt, quality, items, note = '';
  if (json.schema_version === 'sentinel-flamewalker-review.v1') {
    generatedAt = ms(json.generated_at); quality = String(json.freshness || 'UNKNOWN').toUpperCase();
    if (typeof json.data_note === 'string') note = json.data_note;
    items = (json.tickets || []).map(t => ({
      symbol: String(t.chart_symbol || '').toUpperCase(),
      time: ms(t.trigger_candle_close) ?? ms(t.price_as_of),
      direction: dir(t.direction),
      label: [t.ticket_state, String(t.opportunity_state || '').replace(/_/g, ' ').toLowerCase()].filter(Boolean).join(' · '),
      price: num(t.price), trigger: num(t.trigger), stop: num(t.stop), target: num(t.target),
      confidence: num(t.confidence),
    }));
  } else if (json.schema === 'fwce.signals.v1') {
    generatedAt = ms(json.generated_at); quality = String(json.quality || 'UNKNOWN').toUpperCase();
    items = (json.signals || []).map(s => ({
      symbol: String(s.symbol || '').toUpperCase(), venue: s.venue || null, time: ms(s.time), direction: dir(s.direction),
      label: String(s.label || ''), price: num(s.price), trigger: num(s.trigger), stop: num(s.stop), target: num(s.target), confidence: num(s.confidence),
    }));
    if (json.source) sourceName = String(json.source);
    if (typeof json.note === 'string') note = json.note;
  } else return { ok: false, error: 'unknown schema', items: [] };
  items = items.filter(i => i.symbol && i.time !== null);
  const age = generatedAt === null ? Infinity : now - generatedAt;
  return { ok: true, source: sourceName, note: note.slice(0, 240), generatedAt, quality, stale: !(age <= STALE_AFTER_MS) || quality === 'STALE' || quality === 'UNAVAILABLE', items };
}

/** Signals for one instrument. A feed that names no venue applies to the symbol on any venue, and says so. */
export const forInstrument = (feed, inst) => (feed && feed.ok ? feed.items.filter(i => i.symbol === inst.symbol && (!i.venue || i.venue === inst.venue)) : []);
