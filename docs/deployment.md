# Deployment

The browser workspace is a static site built by `site/build.sh` and published
from the `gh-pages` branch.

## Requirements

- Serve over HTTPS so service workers and PWA installation are available.
- Keep all asset URLs relative; the site is deployed under `/openssl-wasm/`.
- Include `.nojekyll`.
- Keep a custom domain optional; if used, update the PWA scope and URL only after
  verifying service-worker scope.
- Do not add third-party CDNs, fonts, analytics, or telemetry.

## Header-capable examples

`deploy/` contains Netlify and host-agnostic examples for enforcing the headers
in `site/_headers`. GitHub Pages does not support them.

## Update process

1. Run `npm test` and `npm run test:site`.
2. Run `./site/build.sh`.
3. Publish the generated `site/dist` to `gh-pages`.
4. Verify the live console, tab switching, Files modal, offline reload, and
   service-worker update path.
5. Bump the service-worker cache version whenever app assets change.

## Security posture

GitHub Pages cannot set custom security headers. The page uses a restrictive CSP
meta tag and same-origin assets. `site/_headers` provides equivalent headers for
hosts that support that format (Netlify, Cloudflare Pages); GitHub Pages ignores
it, so HSTS/frame-ancestors/COOP are not enforceable there. If response headers
or stricter isolation are required, move to controlled static hosting with CSP,
HSTS, and security headers.
