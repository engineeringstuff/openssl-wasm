# API and embedding

## npm module

```js
const openssl = require("openssl-wasm");

const module = await openssl({
  print: (text) => process.stdout.write(text),
  printErr: (text) => process.stderr.write(text),
});

const code = module.callMain(["version"]);
if (code !== 0) throw new Error(`OpenSSL exited with ${code}`);
```

The npm `3.5.10` release ships the 3.5.10 artifact. The browser workspace can
also select the optional 4.1.1 artifact.

## Browser

Load the Emscripten glue, then call the factory with `locateFile` pointing at the
artifact directory. Use a fresh module for each command because the OpenSSL CLI
calls `exit()`.

For browser integrations, the workspace worker demonstrates the recommended
pattern: one module per command, a virtual `/work` filesystem, and structured
output/files returned to the page.

## Security boundaries

The module executes in the page or Node process. It is not an HSM, does not
provide FIPS validation, and cannot protect keys from XSS or a compromised
JavaScript environment. Do not persist production private keys in browser
storage.
