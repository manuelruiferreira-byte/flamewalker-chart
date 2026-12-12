# Contributing

Thank you for helping. A few rules keep the project useful and honest:

- Keep it free: no paywalls, no feature gates, no tracking, no paid data or API keys.
- Indicators work on closed candles and must not look ahead; add a test that proves it.
- Interpretations (Elliott counts, patterns, the 369 hypothesis) are labelled as interpretations. No performance
  claims, no buy or sell calls, no order placement.
- Only add code, data or assets you have the right to publish under the project's licence, and note any
  third-party work in THIRD_PARTY_NOTICES.md.
- Market data stays with its source: do not commit real price history, and do not add endpoints that are not
  public, keyless market data.

## Getting started

```sh
git clone https://github.com/manuelruiferreira-byte/flamewalker-chart.git
cd flamewalker-chart
python3 -m http.server 8080   # then open http://localhost:8080
npm test                      # Node.js 20 or later
```

There is no build step: edit the files and reload the page. The service worker revalidates app files on load, so
a normal reload shows your changes.

## Pull requests

- Keep each pull request to one change, and describe what a user will see differ.
- Run `npm test` before opening it. The release checks must stay green.
- Add or update tests for behaviour you change, and update the README or `docs/METHODOLOGY.md` when what the app
  shows or computes changes.
- By contributing, you agree that your contribution is licensed under the Apache License 2.0, as described in
  section 5 of the licence.
