#!/usr/bin/env bash
set -euo pipefail

cd "$(dirname "$0")"
source ./lib.sh

ref="${1:-}"
if [[ -z "$ref" ]]; then
    package_main="$(node -e 'process.stdout.write(require(process.argv[1]).main)' "$(cd .. && pwd)/package.json")"
    ref="$(basename "$(dirname "$package_main")")"
fi
validate_ref "$ref"

key="${RELEASE_SIGNING_KEY:-}"
name="$(output_name "$ref")"
dir="../bin/$name"

if [[ -z "$key" ]]; then
    echo "error: set RELEASE_SIGNING_KEY to a GPG key id" >&2
    exit 2
fi
if ! command -v gpg >/dev/null 2>&1; then
    echo "error: gpg is required for release signing" >&2
    exit 1
fi
if [[ ! -d "$dir" ]]; then
    echo "error: artifact directory not found: $dir" >&2
    exit 1
fi

verify_artifact "$dir"
verify_provenance "$dir"

for file in SHA256SUMS build.json provenance.json sbom.json; do
    if [[ ! -f "$dir/$file" ]]; then
        echo "error: missing $dir/$file" >&2
        exit 1
    fi
    gpg --batch --yes --armor --detach-sign --local-user "$key" \
        --output "$dir/$file.asc" "$dir/$file"
    gpg --batch --verify "$dir/$file.asc" "$dir/$file" >/dev/null
    echo "Signed and verified $dir/$file"
done
