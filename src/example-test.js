const path = require("path");
const packageJson = require("../package.json");
const opensslWASM = require(path.join(__dirname, "..", packageJson.main));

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
