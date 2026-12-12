# Changelog

## 0.1.0 (12 December 2026)

First public release. The application is release candidate 2 with one small interface fix; the rest of this
release is documentation and release checks. See [docs/release-notes/0.1.0.md](docs/release-notes/0.1.0.md).

- The symbol boxes show their hint in normal case ("Symbol, e.g. SOLUSDT"), so it fits a narrow screen.
- A fuller README: screenshots, requirements, local and hosted installation, installing as an app, controls,
  updating, and the project layout. Contributing and security notes expanded.
- Release checks now also fail on access tokens, private network addresses, credentials inside URLs, unexpected
  e-mail addresses and metadata embedded in images.
- Licence (Apache-2.0) and author line confirmed. Independent review passed.

## 0.1.0-rc.2 (12 December 2026)

Fixes found while testing the first candidate against live data.

- USD-M futures candles stream again. Binance moved these streams to a `/market` route in 2026. The old address
  still opened a socket but sent no candles, so the chart sat at "Connecting" with an unchanging price.
- A stream that opens but sends no candles now counts as down after 12 seconds, and so does one that goes quiet
  for a minute. The chart then switches straight to 30-second updates and says "Delayed" instead of waiting.
- The freshness label also ages while the app is connecting, so a stuck connection can't hide an old price.
- Adding a favorite checks the symbol with the venue first. Unlisted symbols are refused instead of becoming rows
  that can never show a price.
- A signals feed's own data note (for example, which venue its candles come from) is shown on the signals chip.
- Updating the app no longer clears other apps' offline caches when they share a web address. It now removes
  only its own older caches, and it revalidates app files so a new release shows on the next load.
- Elliott targets read as percentages ("A 61.8% of 0→5"). On narrow screens the labels drop the reference leg
  ("A 61.8%") so they cover fewer candles.
- Off-chart target markers are stacked in price order, highest at the top, and price-axis labels make room for
  the last-price tag instead of showing through it.

## 0.1.0-rc.1 (12 December 2026)

First public release candidate, written as a clean project from the author's own Flamewalker Chart.

- Chart with live public candles from Binance Spot and Binance USD-M futures, volume, pan and zoom.
- 9/55/369 EMA and SMA, 369 crossings and distance readout.
- Automatic Elliott count with targets and invalidation, labelled as interpretation.
- Chart patterns on the chart's own swings; RSI pane and divergences.
- Favorites across venues with price freshness; missing prices shown as a dash.
- Optional read-only signals feed with source and freshness.
- Sparse calendar for 2026 and 2027 (astrology, BaZi, numerology).
- Offline sample data, installable app, settings export and import.
- Not included: experimental research layers, code under incompatible licences and trade-oriented tools.
