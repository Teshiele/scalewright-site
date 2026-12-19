# scalewrightadvisory.com

- `site/` is the built static site that Netlify publishes (see `netlify.toml`). `_redirects` and `_headers` live in it.
- `source/` holds the generator. To rebuild, extract the manuscript-source tar to /tmp/src, then run `SITE_OUT=site python3 source/gen.py` followed by `SITE_OUT=site python3 source/read.py /tmp/src`.
- Then `SITE_OUT=site python3 source/make_assets.py` rebuilds the scorecard PDF and the share image, and copy `source/site.css` to `site/assets/css/site.css`.
- Then `SITE_OUT=site python3 source/make_tools.py <manuscript folder>` rebuilds the downloads on /tools (PDFs, the TEA spreadsheet and the Word decision paper) into `site/assets/tools/`.
- Links still to fill in `CFG` at the top of `source/gen.py`: `linkedin`, `photo`, `amazon_print`, `amazon_kindle`, `newsletter_url`, `contact_email` (only once the mailbox exists). Empty values are simply hidden.
- Field Guide post links go in `source/field-guide.txt` (week | day | title | LinkedIn URL).

## Case library (/cases)

- Cases live in `source/cases/<slug>.json` (schema and codebook on /cases/method/). `source/cases.py` builds /cases, the matcher page, `index.json`, `data.json` and `cases.csv`, and appends to the sitemap and llms.txt. Run it LAST: `gen.py`, then `read.py`, then `SITE_OUT=site python3 source/cases.py`.
- `source/cases.css` and `source/cases.js` are copied into the site by `cases.py`.
- `source/cases_config.json` holds `matcher_api` (the Worker URL) and `turnstile_sitekey`. While `matcher_api` is empty the site shows only the instant, in-browser match, and the privacy page leaves out the AI paragraph.

## Case matcher AI readout (worker/)

- A Cloudflare Worker (`worker/src/index.js`) that sends the visitor's description and the instant-match shortlist to Claude Opus 5.5 (low effort, server-side refusal fallback) and returns a readout limited to library cases. Output is checked against the library before it is returned.
- Guardrails: allowed origins only (firsttonne.com and Netlify deploy previews), 30 to 1,500 characters, Turnstile check, 35 readouts a day in total (about USD 100 a month on Opus 5.5) and 3 an hour / 6 a day per visitor (counted in a Durable Object against a daily-salted IP hash; text is never stored). Set a monthly spend limit on the Anthropic key as the hard stop.
- `.github/workflows/case-matcher.yml` deploys it on pushes to main that touch `worker/` or `site/cases/data.json`, once these Actions secrets exist: `CLOUDFLARE_API_TOKEN`, `CLOUDFLARE_ACCOUNT_ID`, `ANTHROPIC_API_KEY`, `TURNSTILE_SECRET`. Then put the Worker URL and the Turnstile site key in `source/cases_config.json` and rebuild.

### Course recommendations in the matcher

`source/cases_config.json` has a `courses` list. A course appears in the matcher (instant match and AI readout) only when `"live": true`, so nothing points at a course that isn't open yet. Example:

```json
{"key": "five-gates", "name": "Tesh's Five Gates course", "url": "/course/", "live": true,
 "blurb": "One line on what it teaches.", "for": "Who it suits and which problems it solves.",
 "stages": ["pilot-decision", "pilot"], "topics": []}
```

Rebuild after changing it. The Worker picks the course up from `library.json` on its next deploy.
