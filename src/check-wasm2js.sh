#!/usr/bin/env bash
set -euo pipefail

cd "$(dirname "$0")"
source ./lib.sh
require_docker

ref="${1:-openssl-3.1.1}"
validate_ref "$ref"

./build-wasm2js.sh "$ref"

name="$(output_name "$ref")-wasm2js"
expected_version="$(expected_version_for_ref "$ref")"
OPENSSL_EXPECTED_VERSION="$expected_version" \
    node "$(cd .. && pwd)/test/run.js" "$(cd .. && pwd)/bin/$name"

echo "WASM2JS verification passed for $ref"
