#!/usr/bin/env bash
set -euo pipefail

root="$(cd "$(dirname "$0")/.." && pwd)"
if [[ ! -f "$root/site/build.sh" ]]; then
    echo "SKIP air-gap test: site source is not present in this package"
    exit 0
fi
tmp="$(mktemp -d "${TMPDIR:-/tmp}/openssl-wasm-airgap-test.XXXXXX")"
trap 'rm -rf "$tmp"' EXIT

"$root/src/build-airgap.sh" "$tmp/bundle" >/dev/null
[[ -f "$tmp/bundle/MANIFEST.sha256" ]]
[[ -f "$tmp/bundle/site/index.html" ]]
[[ -f "$tmp/bundle/bin/openssl-3.5.10/openssl.wasm" ]]
[[ -f "$tmp/bundle/bin/openssl-4.1.1/openssl.wasm" ]]
(cd "$tmp/bundle" && if command -v sha256sum >/dev/null 2>&1; then sha256sum -c MANIFEST.sha256 >/dev/null; else shasum -a 256 -c MANIFEST.sha256 >/dev/null; fi)
tar -tzf "$tmp/bundle.tar.gz" | grep -q './site/index.html'
echo "PASS air-gap bundle manifest and contents"
