const path = require("path");
const opensslWASM = require(
  path.join(__dirname, "..", "bin", "openssl-3.1.0", "openssl.js"),
);

// See https://emscripten.org/docs/api_reference/module.html
const moduleOverrides = {
  print: function (text) {
    console.log(`stdout: ${text}`);
  },
  printErr: function (text) {
    console.error(`stderr: ${text}`);
  },
};

(async () => {
  const openSSL = await opensslWASM(moduleOverrides);
  const exitCode = openSSL.callMain(["version"]);
  if (exitCode !== 0) {
    throw new Error(`OpenSSL exited with code ${exitCode}`);
  }
})().catch((errorDetail) => {
  console.error(`stderr: ${errorDetail}`);
});
