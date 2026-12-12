// Favorites: instruments kept in this browser only (no account). An instrument is its venue plus its symbol, so
// BTCUSDT on Binance Spot and BTCUSDT on Binance USD-M futures are two different favorites with their own prices.
import { formatPrice, freshness, splitSymbol, normalizeSymbol } from './format.js';

export const STORAGE_KEY = 'fwce.favorites.v1';
export const DEFAULT_FAVORITES = [
  { venue: 'binance-spot', symbol: 'BTCUSDT' },
  { venue: 'binance-spot', symbol: 'ETHUSDT' },
  { venue: 'binance-usdm', symbol: 'BTCUSDT' },
];

export const instrumentKey = ({ venue, symbol }) => `${venue}:${symbol}`;

export function createFavorites(storage, venues) {
  const known = v => Object.prototype.hasOwnProperty.call(venues, v);
  let list;
  try {
    const raw = storage && storage.getItem(STORAGE_KEY);
    list = raw ? JSON.parse(raw) : null;
  } catch { list = null; }
  if (!Array.isArray(list)) list = DEFAULT_FAVORITES.map(f => ({ ...f }));
  list = list.filter(f => f && known(f.venue) && normalizeSymbol(f.symbol)).map(f => ({ venue: f.venue, symbol: normalizeSymbol(f.symbol), addedAt: f.addedAt || 0 }));
  const save = () => { try { storage && storage.setItem(STORAGE_KEY, JSON.stringify(list)); } catch { /* private mode: keep in memory */ } };
  return {
    list: () => list.slice(),
    has: inst => list.some(f => instrumentKey(f) === instrumentKey(inst)),
    add(venue, symbol, now = Date.now()) {
      const s = normalizeSymbol(symbol);
      if (!s || !known(venue)) return false;
      if (list.some(f => f.venue === venue && f.symbol === s)) return false;
      list.push({ venue, symbol: s, addedAt: now }); save(); return true;
    },
    remove(inst) { const n = list.length; list = list.filter(f => instrumentKey(f) !== instrumentKey(inst)); if (list.length !== n) save(); return list.length !== n; },
    move(inst, by) {
      const i = list.findIndex(f => instrumentKey(f) === instrumentKey(inst)), j = i + by;
      if (i < 0 || j < 0 || j >= list.length) return false;
      [list[i], list[j]] = [list[j], list[i]]; save(); return true;
    },
    replaceAll(items) { list = (items || []).filter(f => f && known(f.venue) && normalizeSymbol(f.symbol)).map(f => ({ venue: f.venue, symbol: normalizeSymbol(f.symbol), addedAt: f.addedAt || 0 })); save(); },
  };
}

/** What one favorites row shows. `quote` is { price, at, source } or undefined; a missing price stays a dash. */
export function favoriteRow(fav, quote, venues, now = Date.now()) {
  const { base, quote: q } = splitSymbol(fav.symbol), price = quote ? quote.price : null;
  return {
    key: instrumentKey(fav),
    venue: fav.venue,
    symbol: fav.symbol,
    base, quoteAsset: q,
    venueLabel: venues[fav.venue].short,
    priceText: formatPrice(price),
    hasPrice: formatPrice(price) !== '—',
    fresh: quote && quote.error ? { state: 'missing', text: 'unavailable' } : freshness(quote ? quote.at : NaN, now),
  };
}
