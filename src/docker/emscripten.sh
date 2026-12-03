#!/usr/bin/env bash
set -euo pipefail

target_ref="${1:-}"
expected_hash="${EXPECTED_HASH:-}"
wasm2js="${WASM2JS:-0}"

if [[ -z "$target_ref" ]]; then
    echo "usage: emscripten.sh <openssl-tag-or-branch>" >&2
    exit 2
fi

if ! git check-ref-format --branch "$target_ref" >/dev/null 2>&1; then
    echo "error: invalid OpenSSL ref: $target_ref" >&2
    exit 2
fi

if [[ -n "$expected_hash" && ! "$expected_hash" =~ ^([0-9a-f]{40}|[0-9a-f]{64})$ ]]; then
    echo "error: invalid EXPECTED_HASH: $expected_hash" >&2
    exit 2
fi

log_dir="${LOG_DIR:-/WASM}"
timestamp="$(date +%Y%m%d-%H%M%S)"
safe_ref="$(printf '%s' "$target_ref" | tr -c 'A-Za-z0-9_.-' '-')"

fix_output_owner() {
    if [[ -z "${HOST_UID:-}" || -z "${HOST_GID:-}" ]]; then
        return 0
    fi

    local path
    for path in /WASM/openssl.js /WASM/openssl.wasm /WASM/build.commit "$log_dir"/*.txt; do
        [[ -e "$path" ]] || continue
        if ! chown "$HOST_UID:$HOST_GID" "$path"; then
            echo "warning: unable to change ownership of $path" >&2
        fi
    done
}
trap fix_output_owner EXIT
trap 'exit 130' INT
trap 'exit 143' TERM

run_logged() {
    local name="$1"
    shift
    local log="$log_dir/output-${name}-${safe_ref}-${timestamp}.txt"

    echo "==> $name"
    if ! "$@" >"$log" 2>&1; then
        echo "error: $name failed; last 50 lines of $log:" >&2
        tail -n 50 "$log" >&2 || true
        return 1
    fi
    echo "    log: $log"
}

cd /openssl

echo "==> fetching OpenSSL refs"
git fetch --tags --force origin '+refs/heads/*:refs/remotes/origin/*'

resolve_candidates() {
    local ref="$1"
    local commit

    if commit="$(git rev-parse --verify --quiet "refs/tags/${ref}^{commit}")"; then
        printf 'tag:%s\n' "$commit"
    fi

    if commit="$(git rev-parse --verify --quiet "refs/remotes/origin/${ref}^{commit}")"; then
        printf 'branch:%s\n' "$commit"
    fi
}

echo "==> resolving $target_ref"
candidates="$(resolve_candidates "$target_ref")"
if [[ -z "$candidates" ]]; then
    echo "error: unable to resolve $target_ref to a tag or origin branch" >&2
    exit 1
fi

if [[ -n "$expected_hash" ]]; then
    commit="$(printf '%s\n' "$candidates" | awk -F: -v expected="$expected_hash" '$2 == expected { print $2; exit }')"
    if [[ -z "$commit" ]]; then
        echo "error: $target_ref did not resolve to expected commit $expected_hash" >&2
        echo "       candidates: $(printf '%s' "$candidates" | tr '\n' ' ')" >&2
        echo "       the ref moved during the build; rerun the build" >&2
        exit 1
    fi
else
    # Without an expected hash prefer the tag when a tag and branch share a name.
    commit="$(printf '%s\n' "$candidates" | head -n 1 | cut -d: -f2-)"
fi

echo "==> checking out $commit"
git checkout --detach --force "$commit"
git clean -ffdx

actual_hash="$(git rev-parse HEAD)"
if [[ "$actual_hash" != "$commit" ]]; then
    echo "error: HEAD is $actual_hash after checkout, expected $commit" >&2
    exit 1
fi

printf '%s\n' "$actual_hash" >/WASM/build.commit
chmod 0644 /WASM/build.commit

# Some OpenSSL versions pass -m486, which is invalid for wasm32.
sed -i 's/-m486 //g' Configure

# emsdk_env.sh is third-party code; do not let nounset break it.
set +u
# shellcheck disable=SC1091
source /emsdk/emsdk_env.sh
set -u

if [[ "$wasm2js" == "1" ]]; then
    wasm_flags="-s WASM=0"
else
    wasm_flags="-s WASM_BIGINT=1 -s MAYBE_WASM2JS=1"
fi

ldflags="\
-s FILESYSTEM=1 \
-s MODULARIZE=1 \
-s EXPORTED_RUNTIME_METHODS=\"['callMain', 'FS', 'TTY', 'ccall']\" \
-s INVOKE_RUN=0 \
-s EXIT_RUNTIME=0 \
-s EXPORT_ES6=0 \
-s USE_ES6_IMPORT_META=0 \
-s ALLOW_MEMORY_GROWTH=1 \
-s INITIAL_MEMORY=33554432 \
-s STACK_SIZE=5242880 \
-s MALLOC=dlmalloc \
$wasm_flags \
--embed-file /opt/openssl-wasm.cnf@/usr/local/ssl/openssl.cnf \
"
export LDFLAGS="$ldflags"
export CC=emcc
export CXX=emcc

config_opts=(
    no-hw
    no-shared
    no-asm
    no-threads
    no-ssl3
    no-dtls
    no-engine
    no-dso
    no-ui-console
    -static
    no-afalgeng
    -DOPENSSL_NO_AFALGENG=1
    -DSIG_DFL=0
    -DSIG_IGN=0
    -DHAVE_FORK=0
    -DOPENSSL_NO_SPEED=1
    -DNO_SYSLOG
)

# WASM2JS builds are verification-only; skip the OpenSSL test suite to keep
# them practical where supported.
if [[ "$wasm2js" == "1" ]] && grep -q 'no-tests' Configure; then
    config_opts+=(no-tests)
fi

# OpenSSL 3.x enables secure memory by default. WASM has no usable
# mprotect-backed secure arena, so disable it where the option exists.
if grep -q 'secure-memory' Configure; then
    config_opts+=(no-secure-memory)
fi

# Emscripten targets wasm32. Without an explicit target, OpenSSL's ./config
# uses the host architecture (for example linux-aarch64), which selects
# 64-bit BIGNUM assumptions that do not match wasm32 and break key generation.
# OpenSSL 1.0.x ships a non-executable Configure; newer branches ship an
# executable wrapper.
if [[ "$(head -c 2 Configure)" == "#!" ]]; then
    configure_cmd=(./Configure)
else
    configure_cmd=(perl ./Configure)
fi

run_logged configure emconfigure "${configure_cmd[@]}" linux-generic32 "${config_opts[@]}"
sed -i 's/$(CROSS_COMPILE)//' Makefile

run_logged depend make depend
if [[ "$wasm2js" == "1" ]]; then
    run_logged make emmake make -j"${JOBS:-$(nproc)}" build_generated build_libs apps/openssl
else
    run_logged make emmake make -j"${JOBS:-$(nproc)}"
fi

if [[ "$wasm2js" == "1" ]]; then
    if [[ ! -s apps/openssl ]]; then
        echo "error: wasm2js build did not produce apps/openssl" >&2
        exit 1
    fi
    mv apps/openssl /WASM/openssl.js
    chmod 0644 /WASM/openssl.js
else
    if [[ ! -s apps/openssl || ! -s apps/openssl.wasm ]]; then
        echo "error: build did not produce apps/openssl and apps/openssl.wasm" >&2
        exit 1
    fi
    mv apps/openssl /WASM/openssl.js
    mv apps/openssl.wasm /WASM/openssl.wasm
    chmod 0644 /WASM/openssl.js
    chmod 0644 /WASM/openssl.wasm
fi

echo "==> build successful: $target_ref"
