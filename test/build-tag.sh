#!/usr/bin/env bash
set -euo pipefail

repo_root="$(cd "$(dirname "$0")/.." && pwd)"
source "$repo_root/src/lib.sh"
package_version="$(node -e 'process.stdout.write(require(process.argv[1]).version)' "$repo_root/package.json")"
ref="openssl-$package_version"
artifact="$repo_root/bin/$ref"
tmp="$(mktemp -d "${TMPDIR:-/tmp}/openssl-wasm-build-tag.XXXXXX")"
cleanup() { rm -f "$artifact/build.commit"; rm -rf "$tmp"; }
trap cleanup EXIT

commit="$(sed -n 's/.*"commit": "\([^"]*\)".*/\1/p' "$artifact/build.json" | head -n 1)"
fake_bin="$tmp/bin"
mkdir -p "$fake_bin" "$tmp/out"
cat >"$fake_bin/docker" <<'EOF'
#!/usr/bin/env bash
set -euo pipefail
case "$1 ${2:-}" in
    "image inspect")
        fmt=""
        previous=""
        for arg in "$@"; do
            if [[ "$previous" == "--format" ]]; then fmt="$arg"; fi
            previous="$arg"
        done
        case "$fmt" in
            *emsdk.version*) echo "${FAKE_EMSDK_VERSION:-3.1.74}" ;;
            *emsdk.commit*) echo "${FAKE_EMSDK_COMMIT:-3d6d8ee910466516a53e665b86458faa81dae9ba}" ;;
            *ubuntu.snapshot*) echo "${FAKE_UBUNTU_SNAPSHOT:-20261201T000000Z}" ;;
            *source-date-epoch*) echo "${FAKE_SOURCE_DATE_EPOCH:-1796083200}" ;;
            *Id*) echo "sha256:0000000000000000000000000000000000000000000000000000000000000000" ;;
        esac
        exit 0
        ;;
    run*)
        if [[ "${FAKE_FAIL_RUN:-0}" == "1" ]]; then exit 1; fi
        destination=""
        for arg in "$@"; do
            if [[ "$arg" == type=bind,src=*,dst=/WASM ]]; then
                destination="${arg#type=bind,src=}"
                destination="${destination%%,dst=/WASM}"
            fi
        done
        [[ -n "$destination" ]] || exit 1
        if [[ "${FAKE_INVALID_JS:-0}" == "1" ]]; then
            printf 'not a module\n' >"$destination/openssl.js"
        else
            cp "$FAKE_ARTIFACT/openssl.js" "$destination/openssl.js"
            cp "$FAKE_ARTIFACT/openssl.wasm" "$destination/openssl.wasm"
        fi
        if [[ "${FAKE_SKIP_COMMIT:-0}" != "1" ]]; then
            cp "$FAKE_ARTIFACT/build.commit" "$destination/build.commit"
        fi
        exit 0
        ;;
    "rm "*) exit 0 ;;
esac
exit 0
EOF
chmod +x "$fake_bin/docker"

printf '%s\n' "$commit" >"$artifact/build.commit"

passes=0
failures=0
pass() { passes=$((passes + 1)); echo "PASS $1"; }
fail() { failures=$((failures + 1)); echo "FAIL $1" >&2; }

run_build() {
    PATH="$fake_bin:$PATH" \
        FAKE_ARTIFACT="$artifact" \
        FAKE_DOCKER_STATE="$tmp" \
        OUTPUT_ROOT="$tmp/out" \
        "$repo_root/src/build-tag.sh" "$ref"
}

if run_build >/dev/null 2>&1 && [[ -s "$tmp/out/$ref/openssl.js" && -s "$tmp/out/$ref/openssl.wasm" ]]; then
    pass "build-tag happy path"
else
    fail "build-tag happy path"
fi

cp "$tmp/out/$ref/openssl.js" "$tmp/old-js"
if PATH="$fake_bin:$PATH" FAKE_ARTIFACT="$artifact" FAKE_FAIL_RUN=1 OUTPUT_ROOT="$tmp/out" \
    "$repo_root/src/build-tag.sh" "$ref" >/dev/null 2>&1; then
    fail "failed container run is rejected"
else
    pass "failed container run is rejected"
fi
if cmp -s "$tmp/old-js" "$tmp/out/$ref/openssl.js"; then
    pass "failed container run preserves previous artifact"
else
    fail "failed container run preserves previous artifact"
fi

if PATH="$fake_bin:$PATH" FAKE_ARTIFACT="$artifact" FAKE_SKIP_COMMIT=1 OUTPUT_ROOT="$tmp/out" \
    "$repo_root/src/build-tag.sh" "$ref" >/dev/null 2>&1; then
    fail "missing build.commit is rejected"
else
    pass "missing build.commit is rejected"
fi

if PATH="$fake_bin:$PATH" FAKE_ARTIFACT="$artifact" FAKE_SKIP_COMMIT=1 EXPECTED_HASH="$commit" OUTPUT_ROOT="$tmp/out" \
    "$repo_root/src/build-tag.sh" "$ref" >/dev/null 2>&1; then
    fail "missing build.commit cannot satisfy EXPECTED_HASH"
else
    pass "missing build.commit cannot satisfy EXPECTED_HASH"
fi

if PATH="$fake_bin:$PATH" FAKE_ARTIFACT="$artifact" EXPECTED_IMAGE_ID="sha256:1111111111111111111111111111111111111111111111111111111111111111" OUTPUT_ROOT="$tmp/out" \
    "$repo_root/src/build-tag.sh" "$ref" >/dev/null 2>&1; then
    fail "wrong image ID is rejected"
else
    pass "wrong image ID is rejected"
fi

if PATH="$fake_bin:$PATH" FAKE_ARTIFACT="$artifact" FAKE_INVALID_JS=1 OUTPUT_ROOT="$tmp/out" \
    "$repo_root/src/build-tag.sh" "$ref" >/dev/null 2>&1; then
    fail "pre-promotion smoke failure is rejected"
else
    pass "pre-promotion smoke failure is rejected"
fi

if PATH="$fake_bin:$PATH" FAKE_ARTIFACT="$artifact" FAKE_EMSDK_VERSION=9.9.9 OUTPUT_ROOT="$tmp/out" \
    "$repo_root/src/build-tag.sh" "$ref" >/dev/null 2>&1; then
    fail "wrong image label is rejected"
else
    pass "wrong image label is rejected"
fi

if PATH="$fake_bin:$PATH" FAKE_ARTIFACT="$artifact" SOURCE_DATE_EPOCH=123 OUTPUT_ROOT="$tmp/out" \
    "$repo_root/src/build-tag.sh" "$ref" >/dev/null 2>&1; then
    fail "wrong source date is rejected"
else
    pass "wrong source date is rejected"
fi

if PATH="$fake_bin:$PATH" FAKE_ARTIFACT="$artifact" EXPECTED_HASH=0000000000000000000000000000000000000000 OUTPUT_ROOT="$tmp/out" \
    "$repo_root/src/build-tag.sh" "$ref" >/dev/null 2>&1; then
    fail "wrong expected commit is rejected"
else
    pass "wrong expected commit is rejected"
fi


if (( failures > 0 )); then
    echo "$failures build-tag test(s) failed" >&2
    exit 1
fi
echo "All $passes build-tag tests passed"
