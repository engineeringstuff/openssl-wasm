#!/usr/bin/env bash
set -euo pipefail

cd "$(dirname "$0")"
source ./lib.sh
require_docker

repo="$(cd .. && pwd)"
refs=("$@")

if (( ${#refs[@]} == 0 )); then
    package_version="$(node -p 'require(process.argv[1]).version' "$repo/package.json")"
    package_version="${package_version%%+*}"
    package_version="${package_version%%-*}"
    refs=(
        "openssl-$package_version"
        openssl-4.1.1
        openssl-3.1.2
        openssl-3.1.1
        openssl-3.1.0
        openssl-3.0.8
        OpenSSL_1_1_1w
        OpenSSL_1_1_1-stable
    )
fi

if ! command -v node >/dev/null 2>&1; then
    echo "error: node is required to run the smoke tests" >&2
    exit 1
fi

if [[ "${SKIP_IMAGE:-0}" != "1" ]]; then
    ./build-image.sh
fi

failures=0

for ref in "${refs[@]}"; do
    validate_ref "$ref"

    echo "==> matrix: $ref"
    expected_hash="${EXPECTED_HASH:-$(resolve_remote_commit "$ref")}"
    if [[ -z "$expected_hash" ]]; then
        echo "FAILED resolve: $ref" >&2
        failures=$((failures + 1))
        continue
    fi
    if ! EXPECTED_HASH="$expected_hash" ./build-tag.sh "$ref"; then
        echo "FAILED build: $ref" >&2
        failures=$((failures + 1))
        continue
    fi

    name="$(output_name "$ref")"
    expected_version="${OPENSSL_EXPECTED_VERSION:-$(expected_version_for_ref "$ref")}"

    if ! OPENSSL_EXPECTED_VERSION="$expected_version" \
        node "$repo/test/run.js" "$repo/bin/$name"; then
        echo "FAILED smoke: $ref" >&2
        failures=$((failures + 1))
    fi
done

if (( failures > 0 )); then
    echo "Matrix failed for $failures ref(s)" >&2
    exit 1
fi

echo "Matrix complete"
