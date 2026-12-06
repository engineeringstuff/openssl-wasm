#!/usr/bin/env bash
set -euo pipefail

cd "$(dirname "$0")"
source ./lib.sh
require_docker

repo_dir="$(cd .. && pwd)"
if ! command -v node >/dev/null 2>&1; then
    echo "error: node is required for pre-promotion smoke verification" >&2
    exit 1
fi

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
image_id="$(docker image inspect "$image" --format '{{.Id}}')"
if [[ -z "$image_id" ]]; then
    echo "error: Docker image '$image' has no immutable image ID" >&2
    exit 1
fi
if [[ -n "${EXPECTED_IMAGE_ID:-}" && "$image_id" != "$EXPECTED_IMAGE_ID" ]]; then
    echo "error: Docker image ID $image_id does not match EXPECTED_IMAGE_ID $EXPECTED_IMAGE_ID" >&2
    exit 1
fi

emsdk_version="$(image_label "$image_id" org.openssl-wasm.emsdk.version)"
emsdk_commit="$(image_label "$image_id" org.openssl-wasm.emsdk.commit)"
ubuntu_snapshot="$(image_label "$image_id" org.openssl-wasm.ubuntu.snapshot)"
if [[ -z "$emsdk_version" || -z "$emsdk_commit" || -z "$ubuntu_snapshot" ]]; then
    echo "error: Docker image '$image' is missing toolchain labels; run ./build-image.sh" >&2
    exit 1
fi

expected_emsdk_version="${EXPECTED_EMSDK_VERSION:-3.1.74}"
expected_emsdk_commit="${EXPECTED_EMSDK_COMMIT:-3d6d8ee910466516a53e665b86458faa81dae9ba}"
expected_ubuntu_snapshot="${EXPECTED_UBUNTU_SNAPSHOT:-20261201T000000Z}"
expected_source_date_epoch="${EXPECTED_SOURCE_DATE_EPOCH:-1796083200}"
image_source_date_epoch="$(image_label "$image_id" org.openssl-wasm.source-date-epoch)"
source_date_epoch="${SOURCE_DATE_EPOCH:-$image_source_date_epoch}"
source_date_epoch="${source_date_epoch:-$expected_source_date_epoch}"
if [[ ! "$source_date_epoch" =~ ^[0-9]+$ ]]; then
    echo "error: SOURCE_DATE_EPOCH must be a Unix timestamp" >&2
    exit 2
fi
if [[ "$source_date_epoch" != "$expected_source_date_epoch" ]]; then
    echo "error: effective SOURCE_DATE_EPOCH $source_date_epoch does not match expected $expected_source_date_epoch" >&2
    exit 2
fi

if [[ "$emsdk_version" != "$expected_emsdk_version" \
    || "$emsdk_commit" != "$expected_emsdk_commit" \
    || "$ubuntu_snapshot" != "$expected_ubuntu_snapshot" ]]; then
    echo "error: image toolchain labels do not match the expected release toolchain" >&2
    echo "       got emsdk $emsdk_version/$emsdk_commit snapshot $ubuntu_snapshot" >&2
    echo "       expected $expected_emsdk_version/$expected_emsdk_commit snapshot $expected_ubuntu_snapshot" >&2
    exit 1
fi
if [[ -n "$image_source_date_epoch" && "$image_source_date_epoch" != "$expected_source_date_epoch" ]]; then
    echo "error: image source-date label does not match the expected release toolchain" >&2
    exit 1
fi

export SOURCE_DATE_EPOCH="$source_date_epoch"

name="$(output_name "$ref")"
if [[ "$variant" == "wasm2js" ]]; then
    name="$name-wasm2js"
fi
output_root="${OUTPUT_ROOT:-$(pwd)/../bin}"
out_dir="$output_root/$name"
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

recover_artifact "$out_dir" "$parent_dir" "$name" "$variant" "$ref"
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

if ! docker "${docker_args[@]}" "$image_id" "$ref"; then
    preserve_logs
    exit 1
fi

if find "$tmp_dir" -type l -print -quit | grep -q .; then
    echo "error: build output contains a symlink; refusing to promote" >&2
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

container_commit="$(cat "$tmp_dir/build.commit" 2>/dev/null || true)"
if [[ -n "$container_commit" && ! "$container_commit" =~ ^([0-9a-f]{40}|[0-9a-f]{64})$ ]]; then
    echo "error: invalid build.commit from container: $container_commit" >&2
    preserve_logs
    exit 1
fi
if [[ -n "$expected_hash" ]]; then
    if [[ -z "$container_commit" ]]; then
        echo "error: build.commit is missing; cannot prove the container built EXPECTED_HASH $expected_hash" >&2
        preserve_logs
        exit 1
    fi
    if [[ "$container_commit" != "$expected_hash" ]]; then
        echo "error: container built $container_commit, expected $expected_hash" >&2
        preserve_logs
        exit 1
    fi
fi

if ! stage_dir="$(mktemp -d "$parent_dir/.stage-$name.XXXXXX")"; then
    preserve_logs
    exit 1
fi

mv "$tmp_dir"/*.txt "$stage_dir"/ 2>/dev/null || true
mv -f "$tmp_dir/openssl.js" "$stage_dir/openssl.js"
if [[ "$variant" == "wasm" ]]; then
    mv -f "$tmp_dir/openssl.wasm" "$stage_dir/openssl.wasm"
    chmod 0644 "$stage_dir/openssl.wasm"
fi
chmod 0644 "$stage_dir/openssl.js"
built_commit="${container_commit:-$expected_hash}"
if [[ -z "$built_commit" ]]; then
    echo "error: build.commit is missing and no expected hash was provided" >&2
    exit 1
fi

write_artifact_metadata "$stage_dir" "$ref" "$built_commit" \
    "$emsdk_version" "$emsdk_commit" "$ubuntu_snapshot" "$source_date_epoch" "$variant"

sbom_ref="sbom.json"
sbom_sha="$(sha256_file "$stage_dir/$sbom_ref")"
printf '{\n  "ref": "%s",\n  "commit": "%s",\n  "variant": "%s",\n  "image": "%s",\n  "imageId": "%s",\n  "sbom": "%s",\n  "sbomSha256": "%s"\n}\n' \
    "$ref" "$built_commit" "$variant" "$image" "$image_id" "$sbom_ref" "$sbom_sha" >"$stage_dir/provenance.json"
if ! verify_provenance "$stage_dir"; then
    echo "error: staged provenance verification failed" >&2
    exit 1
fi

expected_version="$(expected_version_for_ref "$ref")"
if ! OPENSSL_EXPECTED_VERSION="$expected_version" node "$repo_dir/test/run.js" "$stage_dir"; then
    echo "error: pre-promotion smoke verification failed for $ref" >&2
    exit 1
fi

if ! promote_artifact "$stage_dir" "$out_dir" "$parent_dir" "$name" "$variant"; then
    echo "error: failed to promote artifact for $ref" >&2
    exit 1
fi

echo "Built $ref -> $out_dir"
