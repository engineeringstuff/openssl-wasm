#!/usr/bin/env bash
set -euo pipefail

cd "$(dirname "$0")"
repo="$(cd .. && pwd)"
out="${1:-$PWD/dist}"

rm -rf "$out"
mkdir -p "$out/bin/openssl-3.5.10" "$out/icons"
cp index.html app.js workflows.js worker.js styles.css manifest.webmanifest sw.js README.md .nojekyll "$out/"
cp icons/*.svg icons/*.png "$out/icons/"
cp "$repo/bin/openssl-3.5.10/openssl.js" "$repo/bin/openssl-3.5.10/openssl.wasm" \
    "$repo/bin/openssl-3.5.10/SHA256SUMS" "$repo/bin/openssl-3.5.10/build.json" \
    "$repo/bin/openssl-3.5.10/provenance.json" "$repo/bin/openssl-3.5.10/sbom.json" \
    "$out/bin/openssl-3.5.10/"
cp "$repo/LICENSE" "$repo/LICENSE-OpenSSL" "$out/"
echo "Built $out"
