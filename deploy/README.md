# Header-capable deployment examples

GitHub Pages ignores `site/_headers`. For enforced CSP/HSTS/XFO/COOP headers,
deploy the generated `site/dist` to a host that supports response headers.

- **Netlify:** use `deploy/netlify.toml`; it builds `site/dist` and applies the
  same headers as `site/_headers`.
- **Cloudflare Pages:** set the build command to `bash site/build.sh`, output
  directory to `site/dist`, and keep `site/_headers` in the output.
- **Nginx/Caddy:** mirror the headers from `site/_headers`; serve WASM as
  `application/wasm` and do not rewrite missing asset requests to HTML.

HSTS must only be enabled on an HTTPS host you control.
