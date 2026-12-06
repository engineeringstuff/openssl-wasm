#!/usr/bin/env bash
set -euo pipefail

cd "$(dirname "$0")"
repo="$(cd .. && pwd)"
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

out="${1:-$PWD/dist}"
if [[ -z "$out" ]]; then
    echo "error: empty site output path" >&2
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
    /|"$home_real"|"$repo"|"$repo/site"|"$repo/src"|"$repo/test")
        echo "error: refusing unsafe site output path: $out" >&2
        exit 2
        ;;
    "$repo/site/dist"|"$repo/site/dist/"*|"$repo/dist/"*|"$standard_tmp"/*|"$tmp_root"/*) ;;
    *)
        echo "error: site output must be under site/dist, dist/, or a temporary directory" >&2
        exit 2
        ;;
esac
out="$out_abs"
rm -rf -- "$out"
mkdir -p "$out/bin/openssl-3.5.10" "$out/bin/openssl-4.1.1" "$out/icons" "$out/assets"
cp index.html app.js workflows.js worker.js styles.css manifest.webmanifest sw.js README.md .nojekyll _headers "$out/"
cp icons/*.svg icons/*.png "$out/icons/"
cp assets/* "$out/assets/"
cp "$repo/bin/openssl-3.5.10/openssl.js" "$repo/bin/openssl-3.5.10/openssl.wasm" \
    "$repo/bin/openssl-3.5.10/SHA256SUMS" "$repo/bin/openssl-3.5.10/build.json" \
    "$repo/bin/openssl-3.5.10/provenance.json" "$repo/bin/openssl-3.5.10/sbom.json" \
    "$out/bin/openssl-3.5.10/"
cp "$repo/bin/openssl-4.1.1/openssl.js" "$repo/bin/openssl-4.1.1/openssl.wasm" \
    "$repo/bin/openssl-4.1.1/SHA256SUMS" "$repo/bin/openssl-4.1.1/build.json" \
    "$repo/bin/openssl-4.1.1/provenance.json" "$repo/bin/openssl-4.1.1/sbom.json" \
    "$out/bin/openssl-4.1.1/"
cp "$repo/LICENSE" "$repo/LICENSE-OpenSSL" "$out/"
echo "Built $out"
