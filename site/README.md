# Browser console

A static, local-only OpenSSL command console. It uses a Web Worker for each
command, keeps a small virtual filesystem under `/work`, and does not upload
files or keys.

## Build

From the repository root:

```bash
./site/build.sh
```

The build copies the current `bin/openssl-3.5.10` artifact into `site/dist`.
Serve that directory over HTTP:

```bash
python3 -m http.server 8080 --bind 127.0.0.1 --directory site/dist
```

Open `http://127.0.0.1:8080/`.

## Scope

The console runs a single OpenSSL command per worker request. Commands that
need sockets, engines, hardware tokens, or an interactive TTY are unsupported.
Files are held in memory and are cleared on reload; download anything you need
to keep.

## Deployment

The `site/dist` directory is a static site and can be published from a
`gh-pages` branch. Include `.nojekyll`, serve over HTTPS, and keep all paths
relative to the site root.
