#!/usr/bin/env bash
set -euo pipefail

cd "$(dirname "$0")"
source ./lib.sh
require_docker

ref="${1:-openssl-3.1.1}"
validate_ref "$ref"

VARIANT=wasm2js ./build-tag.sh "$ref"

name="$(output_name "$ref")-wasm2js"
echo "WASM2JS artifact: $(pwd)/../bin/$name"
