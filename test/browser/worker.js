"use strict";

const params = new URLSearchParams(self.location.search);
const BASE = params.get("base");
const expectedVersion = params.get("version") || "3.5.10";
if (!BASE) {
  self.postMessage({ ok: false, error: "worker base URL was not provided" });
  throw new Error("worker base URL was not provided");
}
importScripts(`${BASE}openssl.js`);

(async () => {
  const stdout = [];
  const stderr = [];
  const module = await self.Module({
    locateFile: (file) => `${BASE}${file}`,
    print: (text) => stdout.push(text),
    printErr: (text) => stderr.push(text),
  });

  const code = module.callMain(["version"]);
  const text = stdout.join("\n");
  const reported = (text.match(/OpenSSL\s+(\S+)/) || [])[1] || "";
  const versionOk = code === 0 && (reported === expectedVersion || (reported.startsWith(expectedVersion) && /^[a-z]/.test(reported.charAt(expectedVersion.length))));

  const digestOut = [];
  const digestErr = [];
  const digestModule = await self.Module({
    locateFile: (file) => `${BASE}${file}`,
    print: (value) => digestOut.push(value),
    printErr: (value) => digestErr.push(value),
  });
  digestModule.FS.writeFile("/message.txt", "hello from openssl-wasm");
  const digestCode = digestModule.callMain(["dgst", "-sha256", "/message.txt"]);
  const expected = "d327084dec4aeafe97fb692cfdb68a1e47012497dd0b1123b4453344f01793e5";
  const digestOk = digestCode === 0 && digestOut.join("\n").includes(expected);

  self.postMessage({
    ok: versionOk && digestOk,
    detail: versionOk && digestOk
      ? `${text.trim()}; digest ok`
      : `version exit ${code}: ${stderr.join("\n")}; digest exit ${digestCode}: ${digestErr.join("\n")}`,
  });
})().catch((error) => {
  self.postMessage({ ok: false, error: error instanceof Error ? error.message : String(error) });
});
