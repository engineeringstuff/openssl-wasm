#!/usr/bin/env bash
set -euo pipefail

cd "$(dirname "$0")"

ref="${1:-openssl-3.1.1}"
key="${RELEASE_SIGNING_KEY:-}"
dir="../bin/$ref"

if [[ -z "$key" ]]; then
    echo "error: set RELEASE_SIGNING_KEY to a GPG key id" >&2
    exit 2
fi
if [[ ! -d "$dir" ]]; then
    echo "error: artifact directory not found: $dir" >&2
    exit 1
fi

for file in SHA256SUMS build.json provenance.json; do
    if [[ ! -f "$dir/$file" ]]; then
        echo "error: missing $dir/$file" >&2
        exit 1
    fi
    gpg --batch --yes --armor --detach-sign --local-user "$key" \
        --output "$dir/$file.asc" "$dir/$file"
    echo "Signed $dir/$file"
done
