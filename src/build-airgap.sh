#!/usr/bin/env bash
set -euo pipefail

invocation_dir="$(pwd)"
cd "$(dirname "$0")/.."
source ./src/lib.sh
resolve_path() {
    node -e '
      const fs = require("fs");
      const path = require("path");
      let target = path.resolve(process.argv[1]);
      let parent = target;
      while (!fs.existsSync(parent)) parent = path.dirname(parent);
      const realParent = fs.realpathSync(parent);
      process.stdout.write(path.join(realParent, path.relative(parent, target)));
    ' "$1"
}

out="${1:-$PWD/dist/airgap}"
if [[ "$out" != /* ]]; then
    out="$invocation_dir/$out"
fi
if [[ -z "$out" ]]; then
    echo "error: empty air-gap output path" >&2
    exit 2
fi
out_abs="$(resolve_path "$out")"
tmp_root="${TMPDIR:-/tmp}"; tmp_root="${tmp_root%/}"; tmp_root="$(resolve_path "$tmp_root")"
standard_tmp="$(resolve_path /tmp)"
case "$tmp_root" in
    "$standard_tmp"|"$standard_tmp"/*|/var/folders/*|/private/var/folders/*) ;;
    *) echo "warning: ignoring unsafe TMPDIR; using $standard_tmp" >&2; tmp_root="$standard_tmp"; export TMPDIR="$tmp_root" ;;
esac
home_real="$(resolve_path "$HOME")"
case "$out_abs" in
    /|"$home_real"|"$PWD"|"$PWD/site"|"$PWD/src"|"$PWD/test")
        echo "error: refusing unsafe air-gap output path: $out" >&2
        exit 2
        ;;
    "$PWD/dist"|"$PWD/dist/"*|"$standard_tmp"/*|"$tmp_root"/*) ;;
    *)
        echo "error: air-gap output must be under dist/ or a temporary directory" >&2
        exit 2
        ;;
esac
out="$out_abs"
verify_artifact bin/openssl-3.5.10
verify_provenance bin/openssl-3.5.10
verify_artifact bin/openssl-4.1.1
verify_provenance bin/openssl-4.1.1
rm -rf -- "$out"
mkdir -p "$out/bin"
./site/build.sh "$out/site" >/dev/null
[[ -f "$out/site/index.html" ]] || { echo "error: site bundle was not created" >&2; exit 1; }
for artifact in openssl-3.5.10 openssl-4.1.1; do
    mkdir -p "$out/bin/$artifact"
    cp "bin/$artifact/openssl.js" "bin/$artifact/openssl.wasm" \
        "bin/$artifact/SHA256SUMS" "bin/$artifact/build.json" \
        "bin/$artifact/provenance.json" "bin/$artifact/sbom.json" "$out/bin/$artifact/"
    cp "bin/$artifact"/*.asc "$out/bin/$artifact/" 2>/dev/null || true
done
cp -R docs "$out/docs"
cp README.md SECURITY.md CHANGELOG.md LICENSE LICENSE-OpenSSL "$out/"
cat >"$out/START-HERE.txt" <<'TXT'
This is a self-contained browser build of openssl-wasm.

Serve this directory over HTTP, for example:

    python3 -m http.server 8080 --bind 127.0.0.1

Then open http://127.0.0.1:8080/site/.

The browser workspace contains OpenSSL 3.5.10 LTS and optional 4.1.1.
No account or network-backed cryptographic service is required.
TXT
manifest_tmp="$(mktemp "${TMPDIR:-/tmp}/openssl-wasm-manifest.XXXXXX")"
if command -v sha256sum >/dev/null 2>&1; then
    (cd "$out" && find . -type f ! -name MANIFEST.sha256 -print0 | sort -z | xargs -0 sha256sum) >"$manifest_tmp"
    mv "$manifest_tmp" "$out/MANIFEST.sha256"
    (cd "$out" && sha256sum -c MANIFEST.sha256 >/dev/null)
else
    (cd "$out" && find . -type f ! -name MANIFEST.sha256 -print0 | sort -z | xargs -0 shasum -a 256) >"$manifest_tmp"
    mv "$manifest_tmp" "$out/MANIFEST.sha256"
    (cd "$out" && shasum -a 256 -c MANIFEST.sha256 >/dev/null)
fi
tar -czf "${out%/}.tar.gz" -C "$out" .
echo "Built ${out%/}.tar.gz"
