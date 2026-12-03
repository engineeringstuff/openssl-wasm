#!/usr/bin/env bash
set -euo pipefail

cd "$(dirname "$0")"
source ./lib.sh
require_docker

if ! command -v node >/dev/null 2>&1; then
    echo "error: node is required for artifact checks" >&2
    exit 1
fi

repo="$(cd .. && pwd)"
ref="${1:-}"
if [[ -z "$ref" ]]; then
    package_main="$(node -p 'require(process.argv[1]).main' "$repo/package.json")"
    ref="$(basename "$(dirname "$package_main")")"
fi
validate_ref "$ref"
name="$(output_name "$ref")"
tmp_root="$(mktemp -d "$repo/bin/.repro-$name.XXXXXX")"
trap 'rm -rf "$tmp_root"' EXIT
mkdir -p "$tmp_root/one" "$tmp_root/two"

if [[ "${SKIP_IMAGE:-0}" != "1" ]]; then
    ./build-image.sh
fi

echo "==> reproducibility build 1: $ref"
OUTPUT_ROOT="$tmp_root/one" ./build-tag.sh "$ref"

echo "==> reproducibility build 2: $ref"
OUTPUT_ROOT="$tmp_root/two" ./build-tag.sh "$ref"

verify_provenance "$tmp_root/one/$name" || {
    echo "error: first build provenance is invalid" >&2
    exit 1
}
verify_provenance "$tmp_root/two/$name" || {
    echo "error: second build provenance is invalid" >&2
    exit 1
}

for file in openssl.js openssl.wasm build.json SHA256SUMS sbom.json; do
    if ! cmp -s "$tmp_root/one/$name/$file" "$tmp_root/two/$name/$file"; then
        echo "error: $file differs between reproducibility builds" >&2
        exit 1
    fi
done

if [[ "${REFERENCE:-1}" == "1" && -d "$repo/bin/$name" ]]; then
    for file in openssl.js openssl.wasm build.json SHA256SUMS sbom.json; do
        if ! cmp -s "$tmp_root/one/$name/$file" "$repo/bin/$name/$file"; then
            echo "error: $file differs from the checked-in reference artifact" >&2
            exit 1
        fi
    done
    verify_provenance "$repo/bin/$name" || {
        echo "error: reference provenance is invalid" >&2
        exit 1
    }
    echo "Reference artifact matches: bin/$name"
fi

echo "Reproducibility verified for $ref"
echo "  openssl.js  $(sha256_file "$tmp_root/one/$name/openssl.js")"
echo "  openssl.wasm $(sha256_file "$tmp_root/one/$name/openssl.wasm")"
echo "  build.json  $(sha256_file "$tmp_root/one/$name/build.json")"
echo "  SHA256SUMS  $(sha256_file "$tmp_root/one/$name/SHA256SUMS")"
