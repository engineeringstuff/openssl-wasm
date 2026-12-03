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

variant="${VARIANT:-wasm}"
if [[ "$variant" != "wasm" && "$variant" != "wasm2js" ]]; then
    echo "error: VARIANT must be 'wasm' or 'wasm2js' (got: $variant)" >&2
    exit 2
fi

image="${IMAGE_NAME:-openssl-wasm}"
if ! docker image inspect "$image" >/dev/null 2>&1; then
    echo "error: Docker image '$image' not found; run ./build-image.sh first" >&2
    exit 1
fi

emsdk_version="$(image_label "$image" org.openssl-wasm.emsdk.version)"
emsdk_commit="$(image_label "$image" org.openssl-wasm.emsdk.commit)"
ubuntu_snapshot="$(image_label "$image" org.openssl-wasm.ubuntu.snapshot)"
source_date_epoch="${SOURCE_DATE_EPOCH:-$(image_label "$image" org.openssl-wasm.source-date-epoch)}"
source_date_epoch="${source_date_epoch:-1796083200}"
export SOURCE_DATE_EPOCH="$source_date_epoch"

name="$(output_name "$ref")"
if [[ "$variant" == "wasm2js" ]]; then
    name="$name-wasm2js"
fi
out_dir="$(pwd)/../bin/$name"
parent_dir="$(dirname "$out_dir")"
mkdir -p "$parent_dir"

lock_dir="$parent_dir/.lock-$name"
acquire_lock "$lock_dir"

tmp_dir=""
stage_dir=""
cleanup() {
    if [[ -n "$stage_dir" && -d "$stage_dir" ]]; then
        mkdir -p "$out_dir" 2>/dev/null || true
        mv "$stage_dir"/*.txt "$out_dir"/ 2>/dev/null || true
        rm -rf "$stage_dir"
    fi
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

recover_artifact "$out_dir" "$parent_dir" "$name" "$variant"
cleanup_stale_temp "$parent_dir"
cleanup_stale_locks "$parent_dir"

if ! tmp_dir="$(mktemp -d "$parent_dir/.build-$name.XXXXXX")"; then
    exit 1
fi

preserve_logs() {
    if [[ -d "$out_dir" ]]; then
        mv "$tmp_dir"/*.txt "$out_dir"/ 2>/dev/null || true
    else
        local log_dir="$parent_dir/.failed-logs-$name-$$"
        mkdir -p "$log_dir"
        mv "$tmp_dir"/*.txt "$log_dir"/ 2>/dev/null || true
        echo "build logs: $log_dir" >&2
    fi
}

docker_args=(
    run
    --rm
    --cidfile "$tmp_dir/container.cid"
    --mount "type=bind,src=$tmp_dir,dst=/WASM"
    -e "HOST_UID=$(id -u)"
    -e "HOST_GID=$(id -g)"
    -e "SOURCE_DATE_EPOCH=$source_date_epoch"
)

if [[ -n "${JOBS:-}" ]]; then
    docker_args+=(-e "JOBS=$JOBS")
fi
if [[ -n "$expected_hash" ]]; then
    docker_args+=(-e "EXPECTED_HASH=$expected_hash")
fi
if [[ "$variant" == "wasm2js" ]]; then
    docker_args+=(-e "WASM2JS=1")
fi

if ! docker "${docker_args[@]}" "$image" "$ref"; then
    preserve_logs
    exit 1
fi

artifacts=(openssl.js)
if [[ "$variant" == "wasm" ]]; then
    artifacts+=(openssl.wasm)
fi
for artifact in "${artifacts[@]}"; do
    if [[ ! -s "$tmp_dir/$artifact" ]]; then
        echo "error: build did not produce $tmp_dir/$artifact" >&2
        preserve_logs
        exit 1
    fi
done

if ! stage_dir="$(mktemp -d "$parent_dir/.stage-$name.XXXXXX")"; then
    preserve_logs
    exit 1
fi

mv "$tmp_dir"/*.txt "$stage_dir"/ 2>/dev/null || true
mv -f "$tmp_dir/openssl.js" "$stage_dir/openssl.js"
if [[ "$variant" == "wasm" ]]; then
    mv -f "$tmp_dir/openssl.wasm" "$stage_dir/openssl.wasm"
    chmod 0755 "$stage_dir/openssl.wasm"
fi
chmod 0644 "$stage_dir/openssl.js"
built_commit="$expected_hash"
if [[ -z "$built_commit" && -f "$tmp_dir/build.commit" ]]; then
    built_commit="$(cat "$tmp_dir/build.commit")"
fi

write_artifact_metadata "$stage_dir" "$ref" "$built_commit" \
    "$emsdk_version" "$emsdk_commit" "$ubuntu_snapshot" "$source_date_epoch" "$variant"

if ! promote_artifact "$stage_dir" "$out_dir" "$parent_dir" "$name" "$variant"; then
    echo "error: failed to promote artifact for $ref" >&2
    exit 1
fi

echo "Built $ref -> $out_dir"
