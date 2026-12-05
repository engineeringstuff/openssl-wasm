"use strict";

let base = "";
let glueLoaded = false;

function ensureGlue() {
  if (!base) throw new Error("worker base URL was not provided");
  if (!glueLoaded) {
    importScripts(`${base}openssl.js`);
    glueLoaded = true;
  }
}

function collectFiles(FS, dir, prefix) {
  const output = [];
  for (const name of FS.readdir(dir)) {
    if (name === "." || name === "..") continue;
    const path = `${dir}/${name}`;
    const stat = FS.stat(path);
    const relative = prefix ? `${prefix}/${name}` : name;
    if (FS.isDir(stat.mode)) {
      output.push(...collectFiles(FS, path, relative));
    } else if (FS.isFile(stat.mode)) {
      output.push({ name: relative, data: FS.readFile(path) });
    }
  }
  return output;
}

function safeName(name) {
  const value = String(name || "").replace(/\\/g, "/").replace(/^\/+/, "");
  const parts = value.split("/").filter(Boolean);
  if (parts.length === 0 || parts.some((part) => part === "." || part === "..")) return "";
  return parts.join("/");
}

self.onmessage = async (event) => {
  const { id, base: requestBase, args, files } = event.data;
  if (requestBase) base = requestBase;
  const stdout = [];
  const stderr = [];
  try {
    ensureGlue();
    const module = await self.Module({
      locateFile: (file) => `${base}${file}`,
      print: (text) => stdout.push(text),
      printErr: (text) => stderr.push(text),
    });
    module.FS.mkdirTree("/work");
    module.FS.chdir("/work");
    for (const file of files || []) {
      const name = safeName(file.name);
      if (!name) continue;
      const path = `/work/${name}`;
      const parent = path.slice(0, path.lastIndexOf("/"));
      if (parent) module.FS.mkdirTree(parent);
      module.FS.writeFile(path, file.data);
    }

    let code = 0;
    let error = "";
    try {
      code = module.callMain(args);
    } catch (caught) {
      if (caught && typeof caught.status === "number") {
        code = caught.status;
      } else {
        error = caught instanceof Error ? caught.message : String(caught);
      }
    }

    self.postMessage({
      id,
      code,
      error,
      stdout: stdout.join("\n"),
      stderr: stderr.join("\n"),
      files: collectFiles(module.FS, "/work", ""),
    });
  } catch (error) {
    self.postMessage({
      id,
      code: null,
      error: error instanceof Error ? error.message : String(error),
      stdout: stdout.join("\n"),
      stderr: stderr.join("\n"),
      files: [],
    });
  }
};
