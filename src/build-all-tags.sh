#!/usr/bin/env bash
set -euo pipefail

cd "$(dirname "$0")"
source ./lib.sh
require_docker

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

# CI-only and historical branches are skipped by default. Set the include or
# exclude regex to override the selection.
tag_include="${TAG_INCLUDE-}"
tag_exclude="${TAG_EXCLUDE-}"
branch_include="${BRANCH_INCLUDE-}"
branch_exclude="${BRANCH_EXCLUDE-^(dependabot/|OpenSSL-fips|OpenSSL-engine|SSLeay)}"

if [[ "${SKIP_IMAGE:-0}" != "1" ]]; then
    ./build-image.sh
fi

mkdir -p ../bin
cleanup_stale_locks ../bin
cleanup_stale_temp ../bin

failure_file="$(mktemp "${TMPDIR:-/tmp}/openssl-wasm-failures.XXXXXX")"
pids=()
pid_refs=()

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
    local out="../bin/$name"
    local marker="../bin/$name/build.hash"

    mkdir -p "$out"

    if [[ -f "$marker" && "$(cat "$marker")" == "$hash" ]] \
        && verify_artifact "$out"; then
        echo "Skipping $ref (already built at $hash)"
        return 0
    fi

    # A stale marker, a bad checksum, or a partial artifact must be retried.
    rm -f "$marker"

    echo "Building $ref ($hash)"
    EXPECTED_HASH="$hash" JOBS="${JOBS:-2}" ./build-tag.sh "$ref"

    if ! verify_artifact "$out"; then
        echo "ERROR: artifact verification failed for $ref" >&2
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
    pids=("${pids[@]:1}")
    pid_refs=("${pid_refs[@]:1}")
}

run_refs() {
    local refs="$1"
    local hash
    local ref

    while IFS=$'\t' read -r hash ref; do
        [[ -n "$ref" ]] || continue
        launch "$hash" "$ref"
    done <<<"$refs"
}

# Include every tag and branch. For annotated tags, prefer the peeled commit
# hash so the marker matches the commit that emscripten.sh will check out.
tags="$(git ls-remote --tags https://github.com/openssl/openssl | awk -v include="$tag_include" -v exclude="$tag_exclude" '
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
heads="$(git ls-remote --heads https://github.com/openssl/openssl | awk -v include="$branch_include" -v exclude="$branch_exclude" '
    {
        name = $2
        sub("refs/heads/", "", name)
        if (include != "" && name !~ include) next
        if (exclude != "" && name ~ exclude) next
        print $1 "\t" name
    }
')"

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

echo "Builds complete"
