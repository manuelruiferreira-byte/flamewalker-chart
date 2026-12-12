import test from 'node:test';
import assert from 'node:assert/strict';
import { VENUES, openLive } from '../js/data.js';

// A stand-in for the browser WebSocket: records what was opened and lets a test push messages.
class FakeWS {
  static made = [];
  constructor(url) { this.url = url; this.closed = false; FakeWS.made.push(this); }
  close() { this.closed = true; }
  push(obj) { if (this.onmessage) this.onmessage({ data: JSON.stringify(obj) }); }
}
const kline = (sym, t, c, x = false) => ({ stream: `${sym.toLowerCase()}@kline_1h`, data: { e: 'kline', E: t + 1, s: sym, k: { t, T: t + 3599999, s: sym, i: '1h', o: c, h: c, l: c, c, v: 1, x } } });

test('Live stream: USDⓈ-M candles use the /market route that Binance introduced in 2026', () => {
  assert.ok(VENUES['binance-usdm'].ws.length > 0);
  for (const u of VENUES['binance-usdm'].ws) assert.equal(u, 'wss://fstream.binance.com/market/stream');
});

test('Live stream: a socket that opens but never carries candles is reported offline, then retried', t => {
  t.mock.timers.enable({ apis: ['setTimeout'] });
  FakeWS.made = [];
  const states = [];
  const stop = openLive('binance-usdm', 'BTCUSDT', '1h', () => {}, s => states.push(s), { firstMs: 12000, silenceMs: 60000, WS: FakeWS });
  assert.equal(FakeWS.made[0].url, 'wss://fstream.binance.com/market/stream?streams=btcusdt@kline_1h');
  t.mock.timers.tick(11999);
  assert.deepEqual(states, ['connecting'], 'still waiting for the first candle');
  t.mock.timers.tick(1);
  assert.deepEqual(states, ['connecting', 'offline'], 'no candle in 12 s: offline, so the app polls');
  assert.ok(FakeWS.made[0].closed, 'the silent socket is closed');
  t.mock.timers.tick(1500);
  assert.equal(FakeWS.made.length, 2, 'a new socket is tried after the back-off');
  assert.deepEqual(states, ['connecting', 'offline', 'connecting']);
  stop();
});

test('Live stream: candles go live once, a silence drops to offline, and stop() ends reconnects', t => {
  t.mock.timers.enable({ apis: ['setTimeout'] });
  FakeWS.made = [];
  const states = [], bars = [];
  const stop = openLive('binance-spot', 'ETHUSDT', '1h', (b, x) => bars.push([b.c, x]), s => states.push(s), { firstMs: 12000, silenceMs: 60000, WS: FakeWS });
  const ws = FakeWS.made[0];
  ws.push(kline('ETHUSDT', 1000, 10)); ws.push(kline('ETHUSDT', 1000, 11, true)); ws.push(kline('BTCUSDT', 1000, 99)); ws.push({ result: null, id: 1 });
  assert.deepEqual(bars, [[10, false], [11, true]], 'other symbols and non-candle messages are ignored');
  assert.deepEqual(states, ['connecting', 'live'], 'live is reported once, not per message');
  t.mock.timers.tick(59999);
  assert.deepEqual(states, ['connecting', 'live']);
  t.mock.timers.tick(1);
  assert.deepEqual(states, ['connecting', 'live', 'offline'], 'a minute of silence while live counts as down');
  stop();
  t.mock.timers.tick(60000);
  assert.equal(FakeWS.made.length, 1, 'no reconnect after stop()');
});

test('Live stream: a socket closed by the exchange reconnects with growing back-off', t => {
  t.mock.timers.enable({ apis: ['setTimeout'] });
  FakeWS.made = [];
  const states = [];
  const stop = openLive('binance-spot', 'BTCUSDT', '1h', () => {}, s => states.push(s), { WS: FakeWS });
  FakeWS.made[0].onclose();
  assert.deepEqual(states, ['connecting', 'offline']);
  t.mock.timers.tick(1500); assert.equal(FakeWS.made.length, 2, 'first retry after 1.5 s');
  assert.ok(FakeWS.made[1].url.startsWith('wss://stream.binance.com:9443/stream'), 'the mirror is tried next');
  FakeWS.made[1].onclose();
  t.mock.timers.tick(2999); assert.equal(FakeWS.made.length, 2);
  t.mock.timers.tick(1); assert.equal(FakeWS.made.length, 3, 'second retry after 3 s');
  stop();
});
