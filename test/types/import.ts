import openssl = require("../..");

async function main(): Promise<void> {
  const module = await openssl({
    locateFile: (path, prefix) => `${prefix}${path}`,
    print: (text: string) => void text,
  });
  const code: number = module.callMain(["version"]);
  module.FS.writeFile("/message.txt", "hello");
  const data = module.FS.readFile("/message.txt", { encoding: "utf8" });
  if (typeof data !== "string" || code !== 0) {
    throw new Error("unexpected OpenSSL module result");
  }
}

void main();
