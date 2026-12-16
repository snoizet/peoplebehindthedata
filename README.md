# The People Behind the Data

Public web tool for DPOs and IT teams: describe an IT system, see where it is not compliant with
data protection laws (26 jurisdictions), and generate a Data Privacy Risk Assessment (DPRA) report.

Static site — HTML/CSS/vanilla JS modules, no build framework, no backend, no third-party requests.
Assessments are stored in the visitor's browser (`localStorage`) and can be exported/imported as JSON.

## Run locally

```bash
python tools/serve.py 8766
```

Then open http://127.0.0.1:8766. The dev server disables caching and sends the production
security headers (CSP), so CSP problems show up locally.

## Build and deploy

### Cloudflare Pages (current hosting: https://peoplebehindthedata.pages.dev)

Connect this repository in Cloudflare (Workers & Pages → Create → Pages → Connect to Git), then:

| Setting | Value |
| --- | --- |
| Production branch | `main` |
| Build command | `python tools/build.py` |
| Build output directory | `dist` |
| Environment variables | `SITE_URL` = `https://peoplebehindthedata.pages.dev`, `CONTACT_EMAIL` = the public contact address |

Optional: `GOOGLE_SITE_VERIFICATION` and `BING_SITE_VERIFICATION` (the `content` value of the HTML tag
given by Google Search Console / Bing Webmaster Tools) add the ownership tags to the home page.

The build fails on purpose if no contact address is set. It writes `dist/_headers` (CSP and other
security headers). Every push to `main` redeploys the site.

Audience statistics are off (`analytics: false` in `src/config.js`).

## Structure

| Path | Role |
| --- | --- |
| `index.html`, `404.html`, `assets/` | Page shell, styles (light/dark + print), favicon, social image |
| `src/app.js` | Routing, rendering, storage, events |
| `src/questions.js` | Questionnaire (steps, fields, conditions) |
| `src/engine.js` | Compliance engine: applicable laws, transfer flows, findings, score, risk scale |
| `src/report.js` | Printable DPRA report |
| `src/legal.js` | Legal notice (EN/FR), privacy policy, terms of use |
| `src/data/jurisdictions.js` | Machine-readable rules for the 26 jurisdictions (+ summaries and sources of the extended ones) |
| `src/data/law-texts.js` | Summaries of the 13 core jurisdictions, with official sources |
| `src/data/measures.js` | Security measures catalogue with applicability conditions |
| `src/config.js` | Site name, domain, contact e-mail, hosting provider, premium flag |
| `tools/` | `serve.py` (dev server), `build.py` (dist/), `build_pages.mjs` (law pages and guides), `make_og.py` (social image), `test_cases.js` (engine tests) |
| `data/` | Private source documents — **git-ignored, never deployed** |

## Engine tests

`tools/test_cases.js` holds reference assessments (GDPR, PIPL, PDPO) with the findings a privacy lawyer
expects. With the dev server running, open the site and run in the browser console:

```js
const t = await import('/tools/test_cases.js'); console.table(await t.run())
```

Every case must report `ok: true` after a change to the engine or the jurisdiction data.

## Audience statistics

Off for now (`analytics: false` in `src/config.js`). When enabled, anonymous cookie-less events
(`src/track.js`) are posted to `/api/event` on the site's own domain, which must forward them to a
self-hosted Plausible instance. Locally, `tools/serve.py` prints them. The privacy policy adapts.

## Updating the legal content

Edit `src/data/law-texts.js` (summaries) and `src/data/jurisdictions.js` (rules used by the engine:
adequacy lists, transfer mechanisms, DPO, DPIA, deadlines, article references), then update
`VERIFIED_ON` in `jurisdictions.js`.

## Premium

`CONFIG.premiumGate` reserves report printing/PDF and CSV export to premium users behind a paywall
modal. It is `false` for now. Enforcing it for real needs a backend (accounts + payment), because a
static site cannot protect a client-side feature.

## Licence

Copyright (c) 2026 The People Behind the Data. All rights reserved: the code and content are
published for transparency only, see `LICENSE`.

## Disclaimer

Results are a structured starting point, not legal advice; they must be validated by a DPO or counsel.
