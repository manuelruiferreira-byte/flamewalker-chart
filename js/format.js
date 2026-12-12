// Formatting shared by the chart, favorites and signals. A missing price is shown as a dash, never as zero.

export const MISSING = '—';

/** True only for a usable market price (a positive, finite number). */
export const isPrice = p => typeof p === 'number' && Number.isFinite(p) && p > 0;

export function priceDecimals(p) {
  if (!isPrice(p)) return 2;
  if (p >= 1000) return 2;
  if (p >= 1) return p >= 10 ? 2 : 4;
  // below 1: four significant digits
  return Math.min(10, Math.max(4, 3 - Math.floor(Math.log10(p))));
}

export function formatPrice(p, decimals = priceDecimals(p)) {
  if (!isPrice(p)) return MISSING;
  return p.toLocaleString('en-US', { minimumFractionDigits: decimals, maximumFractionDigits: decimals });
}

export function formatPct(x, digits = 2) {
  if (typeof x !== 'number' || !Number.isFinite(x)) return MISSING;
  return (x > 0 ? '+' : x < 0 ? '−' : '') + Math.abs(x).toFixed(digits) + '%';
}

export function formatAge(ms) {
  if (!Number.isFinite(ms) || ms < 0) return MISSING;
  const s = Math.round(ms / 1000);
  if (s < 60) return s + ' s';
  const m = Math.round(s / 60);
  if (m < 60) return m + ' min';
  const h = Math.floor(m / 60), r = m % 60;
  if (h < 48) return h + ' h' + (r ? ' ' + r + ' min' : '');
  return Math.round(h / 24) + ' days';
}

/**
 * Quote freshness for a price received at `at` (ms). `stale` is the age after which it is no longer current.
 * Returns { state: 'live' | 'stale' | 'missing', text }.
 */
export function freshness(at, now = Date.now(), stale = 120000) {
  if (!Number.isFinite(at)) return { state: 'missing', text: 'no quote' };
  const age = now - at;
  return age <= stale ? { state: 'live', text: age < 5000 ? 'just now' : formatAge(age) + ' ago' } : { state: 'stale', text: 'last ' + formatAge(age) + ' ago' };
}

const QUOTES = ['FDUSD', 'USDT', 'USDC', 'TUSD', 'BUSD', 'EUR', 'TRY', 'BTC', 'ETH', 'BNB'];
export function splitSymbol(symbol) {
  const s = String(symbol || '').toUpperCase();
  for (const q of QUOTES) if (s.length > q.length && s.endsWith(q)) return { base: s.slice(0, -q.length), quote: q };
  return { base: s, quote: '' };
}

/** Upper-case, strip separators, and add USDT to a bare base such as "btc". */
export function normalizeSymbol(s) {
  s = String(s || '').trim().toUpperCase().replace(/[^A-Z0-9]/g, '');
  if (!s) return '';
  if (s.length <= 5 && !/(USDT|USDC|FDUSD)$/.test(s)) s += 'USDT';
  return s;
}

export const timeLabel = (ms, tf) => {
  const d = new Date(ms);
  if (['1d', '3d', '1w'].includes(tf)) return d.toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: '2-digit' });
  return d.toLocaleString(undefined, { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });
};

export const escapeHTML = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
