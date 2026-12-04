"use strict";

const params = new URLSearchParams(self.location.search);
const base = params.get("base");
if (!base) {
  self.postMessage({ ok: false, detail: "worker base URL was not provided" });
  throw new Error("worker base URL was not provided");
}

importScripts(`${base}openssl.js`);

(async () => {
  const stdout = [];
  const stderr = [];
  const module = await self.Module({
    locateFile: (file) => `${base}${file}`,
    print: (text) => stdout.push(text),
    printErr: (text) => stderr.push(text),
  });
  module.FS.writeFile("/message.txt", "hello from openssl-wasm");
  const code = module.callMain(["dgst", "-sha256", "/message.txt"]);
  const ok = code === 0 && stdout.join("\n").includes("d327084dec4aeafe97fb692cfdb68a1e47012497dd0b1123b4453344f01793e5");
  self.postMessage({ ok, detail: stdout.join("\n").trim() || stderr.join("\n").trim() });
})().catch((error) => {
  self.postMessage({ ok: false, detail: error instanceof Error ? error.message : String(error) });
});
