# Licensing and release checklist: Flamewalker Chart 0.1.0

Checked on 12 December 2026 against the files in this tree and its history.

## Licence

| Item | Status | Notes |
| --- | --- | --- |
| Project licence | Done | Apache License 2.0, confirmed by the author (`LICENSE`, `NOTICE`). It carries an explicit patent grant and asks redistributors to keep the `NOTICE` credit. |
| Author line | Done | "Manuel Rui Ferreira (Flamewalker)", confirmed by the author, in `NOTICE`, `README.md`, `package.json` and the About view. |
| Copyright headers | Done | The licence applies to the whole tree through `LICENSE`; no third-party code is vendored. |

## Code provenance

| File | Origin | Status |
| --- | --- | --- |
| `js/indicators.js` | Ported from the author's Flamewalker Chart (SMA, seeded EMA, Wilder RSI, pivots, divergences); ATR and the 369 relation written for this edition | Author's own |
| `js/elliott.js` | Ported from the author's Flamewalker Chart (zigzag, rules, scoring, auto count) | Author's own |
| `js/patterns.js` | Ported from the author's pattern detector of 21 November 2026; logic unchanged, reward-to-risk output removed | Author's own |
| `js/chart.js`, `js/app.js`, `js/data.js`, `js/favorites.js`, `js/format.js`, `js/signals.js`, `js/sample.js`, `css/`, `index.html`, `sw.js` | Written for this edition | Author's own |
| `icons/` | Drawn for this edition | Author's own |
| `tools/build-calendar.mjs` | Written for this edition | Author's own |
| `docs/screenshots/` | Taken from this edition in sample mode; the favorites image uses synthetic prices and its caption says so | Author's own |

## Not included

| Item | Reason |
| --- | --- |
| Code under licences incompatible with Apache-2.0 | Only the author's own code ships. Patterns run on the chart's own swings. |
| Experimental research layers | Not validated, so not part of this edition. The 9/55/369 moving averages are separate and included. |
| Trade-oriented tools (entries, stops, take-profit ladders) | This edition has no trading features. |
| Personal data | Replaced by the public calendar. |
| Research data, lab scripts, private feeds and private service addresses | Private material. |

## Dependencies

| Dependency | Licence | Shipped? |
| --- | --- | --- |
| astronomy-engine 2.1.19 (Don Cross) | MIT | No: development only, to generate `data/calendar.json` |
| Runtime libraries | none | The app has no third-party runtime code, fonts or CDN requests. |

## Data and redistribution

| Item | Status | Notes |
| --- | --- | --- |
| Market data | Done | Fetched by the viewer's browser from Binance public endpoints; nothing is bundled or redistributed. Binance's terms apply to their data. The app labels source and freshness everywhere. |
| Sample data | Done | Synthetic (`js/sample.js`), labelled "Sample data (synthetic)". No real price history is bundled. |
| Screenshots | Done | Chart images in sample mode; favorites image with synthetic prices, captioned as such. No real market data is in the repository. |
| Calendar | Done | Computed from public astronomy and published calendar rules; no third-party text is copied. |
| Signals | Done | No feed ships. `signals.config.json` has `"url": null`; self-hosters add their own feed. |
| Trademarks | Done | Binance is named only as the data source, with a statement that the project is not affiliated. |

## Security and privacy

| Item | Status |
| --- | --- |
| Content Security Policy limits scripts, styles and connections to the app itself and the declared public data endpoints | Done (tested) |
| No keys, tokens, private hosts, private network addresses, credentials in URLs or local paths in the tree | Done (tested) |
| No e-mail addresses except the one the MIT notice requires | Done (tested) |
| No embedded text, EXIF data or timestamps in images | Done (tested) |
| No analytics, cookies or accounts; storage is local only, with export and import | Done |
| Service worker caches app files only, never market data or feeds, and on update removes only its own older caches | Done (tested) |
| No order placement or exchange account access anywhere in the code | Done |

## Repository

| Item | Status |
| --- | --- |
| History | One initial commit. No earlier history is published. |
| Author identity | Commits use the author's GitHub no-reply address. |
| Credential and personal-data scan | Done: the tree and its history were scanned before publication. |

## Release gates

| Gate | Status |
| --- | --- |
| `npm test` passes | Done: 21/21 |
| Desktop and phone layouts checked in a real browser, sample data | Done |
| Live data checked in a real browser | Done: spot and USD-M futures streaming, favorites priced per venue, unlisted symbol refused, calendar (desktop Chrome, 12 December 2026) |
| Independent review | Done: release candidate 2 reviewed in full and passed; the 0.1.0 changes reviewed separately |
| Licence and author line confirmed | Done: 12 December 2026 |
| Donations | Not configured. Support never unlocks features. |
