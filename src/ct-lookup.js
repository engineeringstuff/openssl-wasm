#!/usr/bin/env node
"use strict";

const domain = process.argv[2];

async function main() {
  if (!domain) {
    console.error("usage: node src/ct-lookup.js <domain>");
    process.exit(2);
  }
  const url = `https://crt.sh/?q=${encodeURIComponent(domain)}&output=json`;
  try {
    const response = await fetch(url, { headers: { "User-Agent": "openssl-wasm-ct-lookup" } });
    if (!response.ok) throw new Error(`CT query failed: HTTP ${response.status}`);
    const rows = await response.json();
    const seen = new Map();
    for (const row of rows) {
      for (const name of String(row.name_value || "").split(/\n/)) {
        if (name) seen.set(name, { issuer: row.issuer_name, notAfter: row.not_after, id: row.id });
      }
    }
    console.log(JSON.stringify({ domain, source: "crt.sh", certificates: [...seen.entries()].map(([name, value]) => ({ name, ...value })) }, null, 2));
  } catch (error) {
    console.error(error instanceof Error ? error.message : String(error));
    process.exit(1);
  }
}

main();
