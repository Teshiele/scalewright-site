# scalewrightadvisory.com

- `site/` is the built static site that Netlify publishes (see `netlify.toml`). `_redirects` and `_headers` live in it.
- `source/` holds the generator. To rebuild, extract the manuscript-source tar to /tmp/src, then run `SITE_OUT=site python3 source/gen.py` followed by `SITE_OUT=site python3 source/read.py /tmp/src`.
- Field Guide post links go in `source/field-guide.txt` (week | day | title | LinkedIn URL).
