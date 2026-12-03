#!/usr/bin/env bash
set -euo pipefail

cd "$(dirname "$0")"
source ./lib.sh

repo="$(cd .. && pwd)"
remote="${OPENSSL_REMOTE:-https://github.com/openssl/openssl}"
build_tag_cmd="${BUILD_TAG_CMD:-./build-tag.sh}"
if ! command -v node >/dev/null 2>&1; then
    echo "error: node is required for artifact verification" >&2
    exit 1
fi

N="${N:-8}"
if ! [[ "$N" =~ ^[0-9]+$ ]]; then
    echo "error: N must be a positive integer (got: $N)" >&2
    exit 2
fi
N=$((10#$N))
if (( N < 1 )); then
    echo "error: N must be a positive integer (got: $N)" >&2
    exit 2
fi

# Defaults target final 3.x release tags and active release branches. Set the
# corresponding include/exclude variables (including empty values) to override.
if [[ -n "${TAG_INCLUDE+x}" ]]; then tag_include="$TAG_INCLUDE"; else tag_include='^openssl-3\.[0-9]+\.[0-9]+$'; fi
if [[ -n "${TAG_EXCLUDE+x}" ]]; then tag_exclude="$TAG_EXCLUDE"; else tag_exclude=''; fi
if [[ -n "${BRANCH_INCLUDE+x}" ]]; then branch_include="$BRANCH_INCLUDE"; else branch_include='^(master|openssl-[0-9]+\.[0-9]+|OpenSSL_1_1_1-stable)$'; fi
if [[ -n "${BRANCH_EXCLUDE+x}" ]]; then branch_exclude="$BRANCH_EXCLUDE"; else branch_exclude='^(dependabot/|OpenSSL-fips|OpenSSL-engine|SSLeay)'; fi

tags="$(git ls-remote --tags "$remote" | awk -v include="$tag_include" -v exclude="$tag_exclude" '
    {
        ref = $2
        hash = $1
        if (ref ~ /\^\{\}$/) {
            sub(/\^\{\}$/, "", ref)
            peeled[ref] = hash
        } else {
            direct[ref] = hash
        }
    }
    END {
        for (ref in direct) {
            name = ref
            sub("refs/tags/", "", name)
            if (include != "" && name !~ include) continue
            if (exclude != "" && name ~ exclude) continue
            print ((ref in peeled) ? peeled[ref] : direct[ref]) "\t" name
        }
    }
')"
heads="$(git ls-remote --heads "$remote" | awk -v include="$branch_include" -v exclude="$branch_exclude" '
    {
        name = $2
        sub("refs/heads/", "", name)
        if (include != "" && name !~ include) next
        if (exclude != "" && name ~ exclude) next
        print $1 "\t" name
    }
')"

if [[ "${LIST_ONLY:-0}" == "1" ]]; then
    echo "Tags:"
    printf '%s\n' "$tags" | awk -F '\t' 'NF >= 2 { print "  " $2 }'
    echo "Branches:"
    printf '%s\n' "$heads" | awk -F '\t' 'NF >= 2 { print "  " $2 }'
    exit 0
fi

require_docker

if [[ "${SKIP_IMAGE:-0}" != "1" ]]; then
    ./build-image.sh
fi

output_root="${OUTPUT_ROOT:-$(pwd)/../bin}"
mkdir -p "$output_root"
cleanup_stale_locks "$output_root"
cleanup_stale_temp "$output_root"

failure_file="$(mktemp "${TMPDIR:-/tmp}/openssl-wasm-failures.XXXXXX")"
pids=()
pid_refs=()
launched=0

cleanup() {
    local pid
    if (( ${#pids[@]} > 0 )); then
        for pid in "${pids[@]}"; do
            kill "$pid" 2>/dev/null || true
        done
    fi
    rm -f "$failure_file"
}
trap cleanup EXIT
trap 'exit 130' INT
trap 'exit 143' TERM

build_open() {
    local hash="$1"
    local ref="$2"
    local name
    name="$(output_name "$ref")"
    local out="$output_root/$name"
    local marker="$output_root/$name/build.hash"

    mkdir -p "$out"

    if [[ -f "$marker" && "$(cat "$marker")" == "$hash" ]] \
        && [[ "$(artifact_ref "$out")" == "$ref" ]] \
        && [[ "$(sed -n 's/.*"commit": "\([^"]*\)".*/\1/p' "$out/build.json" | head -n 1)" == "$hash" ]] \
        && verify_artifact "$out" \
        && verify_provenance "$out"; then
        echo "Skipping $ref (already built at $hash)"
        return 0
    fi

    # A stale marker, a bad checksum, or a partial artifact must be retried.
    rm -f "$marker"

    echo "Building $ref ($hash)"
    OUTPUT_ROOT="$output_root" EXPECTED_HASH="$hash" JOBS="${JOBS:-2}" "$build_tag_cmd" "$ref"

    if ! verify_artifact "$out" || ! verify_provenance "$out"; then
        echo "ERROR: artifact/provenance verification failed for $ref" >&2
        return 1
    fi

    expected_version="$(expected_version_for_ref "$ref")"
    if ! OPENSSL_EXPECTED_VERSION="$expected_version" node "$repo/test/run.js" "$out"; then
        echo "ERROR: smoke verification failed for $ref" >&2
        return 1
    fi

    printf '%s\n' "$hash" >"$marker.tmp"
    mv -f "$marker.tmp" "$marker"
    echo "Built $ref"
}

record_failure() {
    local pid="$1"
    local ref="$2"
    local status=0

    wait "$pid" || status=$?
    if (( status != 0 )); then
        echo "FAILED $ref" >&2
        printf '%s\n' "$ref" >>"$failure_file"
    fi
}

launch() {
    local hash="$1"
    local ref="$2"

    build_open "$hash" "$ref" &
    pids+=("$!")
    pid_refs+=("$ref")

    if (( ${#pids[@]} >= N )); then
        reap_one
    fi
}

reap_one() {
    local pid="${pids[0]}"
    local ref="${pid_refs[0]}"

    record_failure "$pid" "$ref"
    if (( ${#pids[@]} > 1 )); then
        pids=("${pids[@]:1}")
        pid_refs=("${pid_refs[@]:1}")
    else
        pids=()
        pid_refs=()
    fi
}

run_refs() {
    local refs="$1"
    local hash
    local ref

    while IFS=$'\t' read -r hash ref; do
        [[ -n "$ref" ]] || continue
        launch "$hash" "$ref"
        launched=$((launched + 1))
    done <<<"$refs"
}

# Include every tag and branch. For annotated tags, prefer the peeled commit
# hash so the marker matches the commit that emscripten.sh will check out.
run_refs "$tags"
run_refs "$heads"

while (( ${#pids[@]} > 0 )); do
    reap_one
done

if [[ -s "$failure_file" ]]; then
    echo "Builds failed for:" >&2
    cat "$failure_file" >&2
    exit 1
fi

if (( launched == 0 )); then
    echo "error: no refs matched the filters; nothing was built" >&2
    exit 1
fi

echo "Builds complete"
