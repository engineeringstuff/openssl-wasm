#!/usr/bin/env bash
set -euo pipefail

cd "$(dirname "$0")"
source ./lib.sh
require_docker

ref="${1:-}"
validate_ref "$ref"

image="${IMAGE_NAME:-openssl-wasm}"
if ! docker image inspect "$image" >/dev/null 2>&1; then
    echo "error: Docker image '$image' not found; run ./build-image.sh first" >&2
    exit 1
fi

name="$(output_name "$ref")"
out_dir="$(pwd)/../bin/$name"
parent_dir="$(dirname "$out_dir")"
mkdir -p "$parent_dir"

lock_dir="$parent_dir/.lock-$name"
acquire_lock "$lock_dir"
trap 'release_lock "$lock_dir"' EXIT
trap 'exit 130' INT
trap 'exit 143' TERM

mkdir -p "$out_dir"

docker run \
    --rm \
    -it \
    --mount "type=bind,src=$out_dir,dst=/WASM" \
    -e "HOST_UID=$(id -u)" \
    -e "HOST_GID=$(id -g)" \
    --entrypoint bash \
    "$image"
