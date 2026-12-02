#!/usr/bin/env bash
set -euo pipefail

cd "$(dirname "$0")"
source ./lib.sh
require_docker

repo="$(cd .. && pwd)"
versions=("$@")
if (( ${#versions[@]} == 0 )); then
    versions=("openssl-3.1.0")
fi

if ! command -v node >/dev/null 2>&1; then
    echo "error: node is required to run the smoke tests" >&2
    exit 1
fi

if command -v shellcheck >/dev/null 2>&1; then
    shellcheck -S warning ./*.sh ./docker/*.sh
fi

if [[ "${SKIP_IMAGE:-0}" != "1" ]]; then
    ./build-image.sh
fi

for version in "${versions[@]}"; do
    validate_ref "$version"
    ./build-tag.sh "$version"

    name="$(output_name "$version")"
    expected_version="${OPENSSL_EXPECTED_VERSION:-}"
    if [[ -z "$expected_version" ]]; then
        if [[ "$version" =~ ^openssl-([0-9]+\.[0-9]+\.[0-9]+)$ ]]; then
            expected_version="${BASH_REMATCH[1]}"
        elif [[ "$version" =~ ^OpenSSL_([0-9]+)_([0-9]+)_([0-9]+)-stable$ ]]; then
            expected_version="${BASH_REMATCH[1]}.${BASH_REMATCH[2]}.${BASH_REMATCH[3]}"
        elif [[ "$version" =~ ^OpenSSL_([0-9]+)_([0-9]+)_([0-9]+)([a-z]+)$ ]]; then
            expected_version="${BASH_REMATCH[1]}.${BASH_REMATCH[2]}.${BASH_REMATCH[3]}${BASH_REMATCH[4]}"
        fi
    fi

    OPENSSL_EXPECTED_VERSION="$expected_version" \
        node "$repo/test/run.js" "$repo/bin/$name"
done
