# Flamewalker Chart

A free, open-source market chart that runs in your browser. Live public candles, the 9 / 55 / 369 moving
averages, automatic Elliott wave interpretations, classic chart patterns, favorites across venues and a sparse
calendar of symbolic dates. No account, no tracking, no paid data, no paywall.

![Flamewalker Chart on a desktop, showing the built-in sample data](docs/screenshots/overview.png)

<table>
  <tr>
    <td width="33%"><img src="docs/screenshots/phone-chart.png" alt="The chart on a phone" width="100%"></td>
    <td width="33%"><img src="docs/screenshots/phone-favorites.png" alt="Favorites on a phone" width="100%"></td>
    <td width="33%"><img src="docs/screenshots/phone-calendar.png" alt="The calendar on a phone" width="100%"></td>
  </tr>
  <tr>
    <td valign="top">Chart: candles, volume, the 369 average and an Elliott count with its targets.</td>
    <td valign="top">Favorites: one ticker on two venues, each with its own price. A missing price is a dash, never zero.</td>
    <td valign="top">Calendar: a few dates a year, each with its tradition and the reason it was chosen.</td>
  </tr>
</table>

The chart images use the app's built-in sample data. The prices in the favorites image are synthetic, for
illustration only.

**Contents:** [Features](#features) · [Install and run](#install-and-run) · [Using it](#using-it) ·
[Data sources and freshness](#data-sources-and-freshness) · [Signals feed](#signals-feed-optional) ·
[Development](#development) · [Privacy and security](#privacy-and-security) · [Licence](#licence-and-credit)

## Features

- **Chart first.** Candles with volume and a large live price that stays in view on a phone. Pan, pinch or
  scroll to zoom, double tap to reset. Timeframes from 15 minutes to 1 week.
- **The 369 average.** EMA and SMA for 9, 55 and 369. Diamonds mark where 9 or 55 crosses 369 on a closed
  candle; a readout gives the distance from 369 in percent and in ATR. The idea that these crossings and large
  extensions away from 369 can mark major moves is the author's research hypothesis, shown for study.
- **Elliott waves.** An automatic count of past swings with the textbook rules checked, its projected targets
  and the level that invalidates it. Counts and targets are interpretations, not forecasts or guarantees.
- **Patterns.** Head and shoulders, double and triple tops and bottoms, triangles, wedges, rectangles and
  channels on the same swings, with measured-move targets. Geometry only.
- **RSI and divergences.** A Wilder RSI pane and regular divergences, each drawn only once confirmed.
- **Favorites.** Ticker, latest price and how fresh it is. The same ticker on two venues (for example BTCUSDT
  on Binance Spot and on Binance USD-M futures) is two separate favorites with separate prices. A missing price
  is shown as a dash, never as zero. Saved in your browser only.
- **Signals (optional, read-only).** A self-hosted copy can show signals from a JSON feed placed beside the
  app. Each signal shows its source and age; stale feeds are flagged. The app never places orders.
- **Calendar.** A few major world transits (eclipses, outer-planet ingresses and conjunctions) and symbolic dates
  from BaZi and numerology, each with its tradition and the one-line reason it was chosen. Kept apart from the
  chart: cultural dates, not market signals.
- **Works offline.** Installable as an app. Without a network it offers synthetic sample candles, clearly
  labelled as such.

## Install and run

Flamewalker Chart is a static site: HTML, CSS and JavaScript modules, with no build step and no runtime
dependencies. Anything that serves files over HTTP can host it.

### Requirements

- A current web browser. Development and testing use current Chrome on desktop and phone-sized screens.
- To run it on your own computer: Python 3, Node.js or any other static file server (only to serve the files).
- Network access to Binance's public market-data endpoints for live prices. Without it, the app offers sample
  data. Binance's services are not available in every country.

### Run it locally

```sh
git clone https://github.com/manuelruiferreira-byte/flamewalker-chart.git
cd flamewalker-chart
python3 -m http.server 8080
```

Then open <http://localhost:8080>. On Windows, use `py -m http.server 8080` if `python3` is not found.

Open the app from a web server, not by double-clicking `index.html`: browsers block JavaScript modules and the
offline cache on `file://` addresses.

### Install it as an app

Flamewalker Chart is a progressive web app. When it is served over HTTPS, or from `localhost`, use your
browser's install option: **Install** in Chrome or Edge on a computer, or **Add to Home screen** on a phone. The
installed app opens in its own window and still works offline with sample data.

### Host your own copy

Copy the files to any static host. With GitHub Pages:

1. Fork this repository, or push a clone of it to your own account.
2. Open the repository's **Settings → Pages**.
3. Under **Build and deployment**, choose **Deploy from a branch**, then the `main` branch and the `/ (root)`
   folder, and save.
4. Open the address GitHub shows once the first deployment has finished.

The app uses relative paths, so it also works from a sub-folder such as
`https://<your-user>.github.io/flamewalker-chart/`. Its Content Security Policy allows connections only to the
app's own origin and to Binance's public endpoints, so a signals feed must be served from the same origin as the
app.

### Updating

Replace the files with the new release. Each release uses its own offline cache and the app revalidates its files
when it loads, so visitors get the new version on their next visit. Favorites and settings are kept.

## Using it

| To | Do this |
| --- | --- |
| Change the instrument | Tap the symbol at the top left, then enter a symbol (for example `ETHUSDT`) and pick the venue. Sample data is offered there too. |
| Change the timeframe | Use 15m, 1H, 4H, 1D or 1W above the chart. |
| Choose what is drawn | Open **Layers**: the 9, 55 and 369 EMA and SMA, 369 crossings, the Elliott count and its targets, patterns, the RSI pane and divergences, volume and the signals feed. |
| Move around the chart | Touch: drag to pan, pinch to zoom, double tap to reset. Mouse: drag to pan, scroll to zoom. With the chart focused, the arrow keys pan, `+` and `-` zoom, and `0` or `Home` resets. |
| Keep an instrument | Tap the star. The **Favorites** tab shows each favorite's latest price and its age. Tap a row to open its chart, or **Edit** to reorder and remove. |
| Move your setup to another device | **About → Export settings**, then **Import settings** on the other device. |

`Esc` closes any open panel.

## Data sources and freshness

Candles and quotes come straight from Binance's public market-data endpoints, requested by the viewer's own
browser: `data-api.binance.vision` and `api.binance.com` (spot), `fapi.binance.com` (USD-M futures), and their
public WebSocket streams. No key, no account, no server in between, and nothing is redistributed by this project.
Binance's terms apply to their data.

The badge beside the price says how current the chart is:

| Badge | Meaning |
| --- | --- |
| Live | Candles are streaming. |
| Connecting | The stream is opening. If no candle arrives within 12 seconds, the badge changes to Delayed. |
| Delayed | The stream dropped or went quiet for a minute; the chart refreshes every 30 seconds until it returns. |
| No update … | Nothing has arrived for the time shown; the last price may be out of date. |
| Offline | The exchange cannot be reached. |
| Sample data | Synthetic candles for trying the app. Not market data. |

## Signals feed (optional)

Signals are off unless `signals.config.json`, next to `index.html`, names a feed on the same origin:

```json
{ "url": "signals.json", "name": "My signals" }
```

The feed may use the generic schema below (or the Sentinel review schema the parser also reads):

```json
{
  "schema": "fwce.signals.v1",
  "source": "My signals",
  "generated_at": "2026-12-12T11:45:10Z",
  "quality": "OK",
  "note": "Signals come from 1-hour closed candles.",
  "signals": [
    { "symbol": "BTCUSDT", "venue": "binance-spot", "time": "2026-12-12T11:45:00Z", "direction": "BULLISH", "label": "breakout watch", "price": 98450 }
  ]
}
```

A feed older than 30 minutes, or marked `STALE` or `UNAVAILABLE`, is shown as stale and its markers are faded.
The optional `note` is shown with the feed's source, for anything a viewer should know about where the signals
come from. Signals are display only: nothing in the app can place an order.

## Development

Development needs Node.js 20 or later.

```sh
npm test                 # the test suites, with Node's built-in runner; no browser needed
npm install              # only needed to regenerate the calendar
npm run build-calendar   # writes data/calendar.json
```

The tests cover the indicators (including no look-ahead), the Elliott rules, pattern detection, the live stream's
silence watchdog, favorites across venues and missing prices, quote freshness, the signals parser, the calendar's
sparseness and wording, the service worker's cache handling, and release checks that fail on keys, tokens, private
hosts and addresses, local paths, unexpected e-mail addresses, image metadata or undeclared network endpoints.

How each overlay is computed is described in [docs/METHODOLOGY.md](docs/METHODOLOGY.md).

### Project layout

```text
index.html                 app shell and Content Security Policy
css/app.css                styles
js/app.js                  views, state and wiring
js/chart.js                canvas chart: candles, overlays and gestures
js/data.js                 public REST and WebSocket market data, with the freshness watchdog
js/indicators.js           SMA, seeded EMA, Wilder RSI, ATR, pivots and divergences
js/elliott.js              zigzag swings, Elliott rules, scoring and targets
js/patterns.js             classic chart patterns on confirmed swings
js/favorites.js            favorites kept in the browser
js/signals.js              read-only signals feed parser
js/format.js               price, time and freshness formatting
js/sample.js               synthetic sample candles
data/calendar.json         the generated calendar
sw.js                      offline cache for the app's own files
manifest.webmanifest       app manifest
tools/build-calendar.mjs   calendar generator (development only)
tests/                     test suites
docs/                      methodology, release notes and screenshots
```

## Privacy and security

No analytics, no cookies, no accounts. Favorites and settings stay in your browser's local storage; export them
from the About view to move them to another device. The service worker caches the app's own files only, never
market data or signals.

Please report security problems privately, as described in [SECURITY.md](SECURITY.md).

## Contributing and support

Contributions are welcome; see [CONTRIBUTING.md](CONTRIBUTING.md). Support is voluntary and never unlocks
features; no donation provider is configured.

Release history is in [CHANGELOG.md](CHANGELOG.md), and the notes for this release are in
[docs/release-notes/0.1.0.md](docs/release-notes/0.1.0.md).

## Licence and credit

Apache License 2.0 (see [LICENSE](LICENSE) and [NOTICE](NOTICE)). Created by Manuel Rui Ferreira (Flamewalker)
and contributors. Third-party notices are in [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md), and the release
checklist in [LICENSING_CHECKLIST.md](LICENSING_CHECKLIST.md).

Flamewalker Chart is an independent project and is not affiliated with Binance.

Not financial advice. Interpretations and patterns describe the past; they do not predict prices.
