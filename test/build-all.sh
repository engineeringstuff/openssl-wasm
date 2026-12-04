#!/usr/bin/env bash
set -euo pipefail

repo_root="$(cd "$(dirname "$0")/.." && pwd)"
package_version="$(node -e 'process.stdout.write(require(process.argv[1]).version)' "$repo_root/package.json")"
ref="openssl-$package_version"
artifact="$repo_root/bin/$ref"
tmp="$(mktemp -d "${TMPDIR:-/tmp}/openssl-wasm-build-all.XXXXXX")"
trap 'rm -rf "$tmp"' EXIT
remote="$tmp/remote"
fake_bin="$tmp/bin"
fake_build="$tmp/fake-build-tag.sh"
mkdir -p "$remote" "$fake_bin"

git -C "$remote" init -q
git -C "$remote" -c user.email=test@example.invalid -c user.name=Test commit --allow-empty -qm initial
git -C "$remote" branch -M master
git -C "$remote" tag "$ref"
git -C "$remote" tag openssl-3.1.1
commit="$(git -C "$remote" rev-parse HEAD)"

cat >"$fake_bin/docker" <<'EOF'
#!/usr/bin/env bash
exit 0
EOF
chmod +x "$fake_bin/docker"

cat >"$fake_build" <<EOF
#!/usr/bin/env bash
set -euo pipefail
ref="\$1"
out="\$OUTPUT_ROOT/\$ref"
mkdir -p "\$out"
cp "$artifact/openssl.js" "\$out/openssl.js"
cp "$artifact/openssl.wasm" "\$out/openssl.wasm"
cp "$artifact/SHA256SUMS" "\$out/SHA256SUMS"
cp "$artifact/build.json" "\$out/build.json"
cp "$artifact/provenance.json" "\$out/provenance.json"
cp "$artifact/sbom.json" "\$out/sbom.json"
if [[ "\${FAKE_BUILD_FAIL:-0}" == "1" ]]; then exit 1; fi
EOF
chmod +x "$fake_build"

passes=0
failures=0
pass() { passes=$((passes + 1)); echo "PASS $1"; }
fail() { failures=$((failures + 1)); echo "FAIL $1" >&2; }

run_all() {
    PATH="$fake_bin:$PATH" \
        OPENSSL_REMOTE="$remote" \
        BUILD_TAG_CMD="$fake_build" \
        SKIP_IMAGE=1 \
        OUTPUT_ROOT="$tmp/out" \
        TAG_INCLUDE="^$ref$" \
        BRANCH_INCLUDE='^$' \
        "$repo_root/src/build-all-tags.sh"
}

if run_all >/dev/null 2>&1 && [[ "$(cat "$tmp/out/$ref/build.hash")" == "$commit" ]]; then
    pass "build-all successful build and marker"
else
    fail "build-all successful build and marker"
fi

if PATH="$fake_bin:$PATH" OPENSSL_REMOTE="$remote" BUILD_TAG_CMD="$fake_build" SKIP_IMAGE=1 \
    OUTPUT_ROOT="$tmp/out" TAG_INCLUDE='^does-not-exist$' BRANCH_INCLUDE='^$' \
    "$repo_root/src/build-all-tags.sh" >/dev/null 2>&1; then
    fail "build-all zero-match fails"
else
    pass "build-all zero-match fails"
fi

if PATH="$fake_bin:$PATH" FAKE_BUILD_FAIL=1 OPENSSL_REMOTE="$remote" BUILD_TAG_CMD="$fake_build" SKIP_IMAGE=1 \
    OUTPUT_ROOT="$tmp/out" TAG_INCLUDE="^$ref$" BRANCH_INCLUDE='^$' \
    "$repo_root/src/build-all-tags.sh" >/dev/null 2>&1; then
    fail "build-all records a failed build"
else
    pass "build-all records a failed build"
fi

list_out="$(PATH="$fake_bin:$PATH" OPENSSL_REMOTE="$remote" LIST_ONLY=1 TAG_INCLUDE='^openssl-3\.[0-9]+' TAG_EXCLUDE='3\.1\.1$' BRANCH_INCLUDE='^master$' \
    "$repo_root/src/build-all-tags.sh" 2>&1)" || true
if grep -q "$ref" <<<"$list_out" \
    && grep -q 'master' <<<"$list_out" \
    && ! grep -q 'openssl-3.1.1' <<<"$list_out"; then
    pass "build-all list-only filters"
else
    fail "build-all list-only filters"
fi

if (( failures > 0 )); then
    echo "$failures build-all test(s) failed" >&2
    exit 1
fi
echo "All $passes build-all tests passed"
