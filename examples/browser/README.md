# Browser example

Serve the repository root so `bin/openssl-3.5.10/` and this page share an origin:

```bash
python3 -m http.server 8080 --bind 127.0.0.1
```

Open `http://127.0.0.1:8080/examples/browser/`.

The page loads the Emscripten glue with a classic `<script>` tag, runs
`version` and `dgst`, and starts the same module in a Web Worker. Each OpenSSL
command uses a fresh module instance because the CLI calls `exit()`.

When the packaged OpenSSL version changes, update the path in `index.html`,
`app.js` is version-independent. The example is also used by the browser test
suite.
