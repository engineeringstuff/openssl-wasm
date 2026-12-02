#!/usr/bin/env bash
set -euo pipefail

cd "$(dirname "$0")"
source ./lib.sh
require_docker

ref="${1:-}"
validate_ref "$ref"

expected_hash="${EXPECTED_HASH:-}"
if [[ -n "$expected_hash" && ! "$expected_hash" =~ ^([0-9a-f]{40}|[0-9a-f]{64})$ ]]; then
    echo "error: invalid EXPECTED_HASH: $expected_hash" >&2
    exit 2
fi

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

tmp_dir=""
cleanup() {
    if [[ -n "$tmp_dir" && -f "$tmp_dir/container.cid" ]]; then
        docker rm -f "$(cat "$tmp_dir/container.cid")" >/dev/null 2>&1 || true
    fi
    if [[ -n "$tmp_dir" ]]; then
        rm -rf "$tmp_dir"
    fi
    release_lock "$lock_dir"
}
trap cleanup EXIT
trap 'exit 130' INT
trap 'exit 143' TERM

if ! tmp_dir="$(mktemp -d "$parent_dir/.build-$name.XXXXXX")"; then
    exit 1
fi

preserve_logs() {
    mkdir -p "$out_dir" 2>/dev/null || true
    mv "$tmp_dir"/*.txt "$out_dir"/ 2>/dev/null || true
}

docker_args=(
    run
    --rm
    --cidfile "$tmp_dir/container.cid"
    --mount "type=bind,src=$tmp_dir,dst=/WASM"
    -e "HOST_UID=$(id -u)"
    -e "HOST_GID=$(id -g)"
)

if [[ -n "${JOBS:-}" ]]; then
    docker_args+=(-e "JOBS=$JOBS")
fi
if [[ -n "$expected_hash" ]]; then
    docker_args+=(-e "EXPECTED_HASH=$expected_hash")
fi

if ! docker "${docker_args[@]}" "$image" "$ref"; then
    preserve_logs
    exit 1
fi

for artifact in openssl.js openssl.wasm; do
    if [[ ! -s "$tmp_dir/$artifact" ]]; then
        echo "error: build did not produce $tmp_dir/$artifact" >&2
        preserve_logs
        exit 1
    fi
done

preserve_logs
mkdir -p "$out_dir"
mv -f "$tmp_dir/openssl.js" "$out_dir/.openssl.js.new"
mv -f "$tmp_dir/openssl.wasm" "$out_dir/.openssl.wasm.new"
mv -f "$out_dir/.openssl.js.new" "$out_dir/openssl.js"
mv -f "$out_dir/.openssl.wasm.new" "$out_dir/openssl.wasm"
chmod 0644 "$out_dir/openssl.js"
chmod 0755 "$out_dir/openssl.wasm"

echo "Built $ref -> $out_dir"
