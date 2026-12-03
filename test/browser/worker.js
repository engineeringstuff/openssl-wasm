"use strict";

importScripts("/bin/openssl-3.1.1/openssl.js");

(async () => {
  const stdout = [];
  const stderr = [];
  const module = await self.Module({
    locateFile: (file) => `/bin/openssl-3.1.1/${file}`,
    print: (text) => stdout.push(text),
    printErr: (text) => stderr.push(text),
  });

  const code = module.callMain(["version"]);
  const text = stdout.join("\n");
  const ok = code === 0 && text.includes("3.1.1");
  self.postMessage({
    ok,
    detail: ok ? text.trim() : `exit ${code}: ${stderr.join("\n")}`,
  });
})().catch((error) => {
  self.postMessage({ ok: false, error: error instanceof Error ? error.message : String(error) });
});
