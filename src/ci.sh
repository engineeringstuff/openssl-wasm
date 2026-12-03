#!/usr/bin/env bash
set -euo pipefail

cd "$(dirname "$0")"
source ./lib.sh

repo="$(cd .. && pwd)"
bash "$repo/test/build-system.sh"
require_docker
versions=("$@")
if (( ${#versions[@]} == 0 )); then
    package_version="$(node -p 'require(process.argv[1]).version' "$repo/package.json")"
    package_version="${package_version%%+*}"
    package_version="${package_version%%-*}"
    versions=("openssl-$package_version")
fi

if ! command -v node >/dev/null 2>&1; then
    echo "error: node is required to run the smoke tests" >&2
    exit 1
fi

if command -v shellcheck >/dev/null 2>&1; then
    shellcheck -S warning ./*.sh ./docker/*.sh ../test/*.sh
fi

if [[ "${SKIP_IMAGE:-0}" != "1" ]]; then
    ./build-image.sh
fi

for version in "${versions[@]}"; do
    validate_ref "$version"
    expected_hash="${EXPECTED_HASH:-$(resolve_remote_commit "$version")}"
    if [[ -z "$expected_hash" ]]; then
        echo "error: unable to resolve $version on origin" >&2
        exit 1
    fi
    EXPECTED_HASH="$expected_hash" ./build-tag.sh "$version"

    name="$(output_name "$version")"
    expected_version="${OPENSSL_EXPECTED_VERSION:-$(expected_version_for_ref "$version")}"

    OPENSSL_EXPECTED_VERSION="$expected_version" \
        node "$repo/test/run.js" "$repo/bin/$name"
    node "$repo/test/esm-run.mjs" "$repo/bin/$name/openssl.js"
done
