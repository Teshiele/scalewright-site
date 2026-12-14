# scalewrightadvisory.com

- `site/` is the built static site that Netlify publishes (see `netlify.toml`). `_redirects` and `_headers` live in it.
- `source/` holds the generator. To rebuild, extract the manuscript-source tar to /tmp/src, then run `SITE_OUT=site python3 source/gen.py` followed by `SITE_OUT=site python3 source/read.py /tmp/src`.
- Then `SITE_OUT=site python3 source/make_assets.py` rebuilds the scorecard PDF and the share image, and copy `source/site.css` to `site/assets/css/site.css`.
- Then `SITE_OUT=site python3 source/make_tools.py <manuscript folder>` rebuilds the downloads on /tools (PDFs, the TEA spreadsheet and the Word decision paper) into `site/assets/tools/`.
- Links still to fill in `CFG` at the top of `source/gen.py`: `linkedin`, `photo`, `amazon_print`, `amazon_kindle`, `newsletter_url`, `contact_email` (only once the mailbox exists). Empty values are simply hidden.
- Field Guide post links go in `source/field-guide.txt` (week | day | title | LinkedIn URL).
