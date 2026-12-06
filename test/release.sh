#!/usr/bin/env bash
set -euo pipefail

repo_root="$(cd "$(dirname "$0")/.." && pwd)"
if ! git -C "$repo_root" rev-parse --git-dir >/dev/null 2>&1; then
    echo "FAIL release tests: git metadata is required for release checks" >&2
    exit 1
fi

repo_root="$(cd "$(dirname "$0")/.." && pwd)"
package_version="$(node -e 'process.stdout.write(require(process.argv[1]).version)' "$repo_root/package.json")"
ref="openssl-$package_version"
artifact="$repo_root/bin/$ref"
tmp_root="${TMPDIR:-/tmp}"; tmp_root="${tmp_root%/}"
tmp="$(mktemp -d "$tmp_root/openssl-wasm-release.XXXXXX")"
dirty_file="$repo_root/.release-guard-dirty-test"
sbom_file="$repo_root/docs/sbom/openssl-wasm-$package_version.cdx.json"
cleanup() {
    rm -f "$dirty_file"
    if [[ -f "$tmp/sbom.saved" ]]; then mv "$tmp/sbom.saved" "$sbom_file"; fi
    rm -rf "$tmp"
}
trap cleanup EXIT

passes=0
failures=0
pass() { passes=$((passes + 1)); echo "PASS $1"; }
fail() { failures=$((failures + 1)); echo "FAIL $1" >&2; }

if "$repo_root/src/check-supply-chain.sh" >/dev/null 2>&1; then
    pass "supply-chain baseline"
else
    fail "supply-chain baseline"
fi

if MAX_SNAPSHOT_AGE_DAYS=0 "$repo_root/src/check-supply-chain.sh" >/dev/null 2>&1; then
    fail "invalid snapshot age is rejected"
else
    pass "invalid snapshot age is rejected"
fi

mv "$sbom_file" "$tmp/sbom.saved"
sbom_output="$(STRICT_SUPPLY_CHAIN=1 "$repo_root/src/check-supply-chain.sh" 2>&1 || true)"
if [[ "$sbom_output" == *"SBOM"* ]]; then
    pass "strict supply-chain rejects a missing SBOM"
else
    fail "strict supply-chain rejects a missing SBOM"
fi
mv "$tmp/sbom.saved" "$sbom_file"

touch "$dirty_file"
if "$repo_root/src/release-guard.sh" >/dev/null 2>&1; then
    fail "release guard rejects a dirty tree"
else
    pass "release guard rejects a dirty tree"
fi
rm -f "$dirty_file"

if env -u RELEASE_SIGNING_KEY "$repo_root/src/sign-release.sh" "$ref" >/dev/null 2>&1; then
    fail "signing requires a key"
else
    pass "signing requires a key"
fi

if env RELEASE_SIGNING_KEY=test "$repo_root/src/sign-release.sh" '-bad-ref' >/dev/null 2>&1; then
    fail "signing rejects an unsafe ref"
else
    pass "signing rejects an unsafe ref"
fi

sign_repo="$tmp/sign-repo"
mkdir -p "$sign_repo/bin" "$tmp/gnupg"
cp -R "$artifact" "$sign_repo/bin/$ref"
cp -R "$repo_root/src" "$sign_repo/src"
chmod 700 "$tmp/gnupg"
export GNUPGHOME="$tmp/gnupg"
gpg --batch --pinentry-mode loopback --passphrase '' --quick-generate-key \
    "OpenSSL WASM Test <test@example.invalid>" ed25519 sign 0 >/dev/null 2>&1
signing_key="$(gpg --batch --with-colons --list-secret-keys 2>/dev/null | awk -F: '$1 == "fpr" { print $10; exit }')"
if [[ -z "$signing_key" ]]; then
    fail "temporary signing key creation"
else
    if RELEASE_SIGNING_KEY="$signing_key" EXPECTED_SIGNING_FINGERPRINT="$signing_key" EXPECTED_SHA256SUMS="$artifact/SHA256SUMS" "$sign_repo/src/sign-release.sh" "$ref" >/dev/null 2>&1; then
        pass "release signing"
    else
        fail "release signing"
    fi
    if gpg --batch --verify "$sign_repo/bin/$ref/SHA256SUMS.asc" \
        "$sign_repo/bin/$ref/SHA256SUMS" >/dev/null 2>&1; then
        pass "release signature verification"
    else
        fail "release signature verification"
    fi
fi
if EXPECTED_SIGNING_FINGERPRINT=0000000000000000000000000000000000000000 RELEASE_SIGNING_KEY="$signing_key" EXPECTED_SHA256SUMS="$artifact/SHA256SUMS" "$sign_repo/src/sign-release.sh" "$ref" >/dev/null 2>&1; then
    fail "wrong signing fingerprint is rejected"
else
    pass "wrong signing fingerprint is rejected"
fi
unset GNUPGHOME

if EXPECTED_RELEASE_FINGERPRINT=0000000000000000000000000000000000000000 "$repo_root/src/check-supply-chain.sh" >/dev/null 2>&1; then
    fail "wrong release key fingerprint is rejected"
else
    pass "wrong release key fingerprint is rejected"
fi

if env -u GITHUB_ACTIONS -u ACTIONS_ID_TOKEN_REQUEST_URL -u ACTIONS_ID_TOKEN_REQUEST_TOKEN "$repo_root/src/publish-provenance.sh" >/dev/null 2>&1; then
    fail "provenance publishing requires OIDC"
else
    pass "provenance publishing requires OIDC"
fi
for form in "--ignore-scripts=true" "--ignore-scripts=1"; do
    if GITHUB_ACTIONS=true ACTIONS_ID_TOKEN_REQUEST_URL=https://example.invalid ACTIONS_ID_TOKEN_REQUEST_TOKEN=test "$repo_root/src/publish-provenance.sh" "$form" >/dev/null 2>&1; then
        fail "provenance publishing rejects $form"
    else
        pass "provenance publishing rejects $form"
    fi
done

if EXPECTED_RELEASE_COMMIT=0000000000000000000000000000000000000000 "$repo_root/src/check-supply-chain.sh" >/dev/null 2>&1; then
    fail "wrong expected release commit is rejected"
else
    pass "wrong expected release commit is rejected"
fi

if EXPECTED_RELEASE_IMAGE_ID=sha256:0000000000000000000000000000000000000000000000000000000000000000 "$repo_root/src/check-supply-chain.sh" >/dev/null 2>&1; then
    fail "wrong expected release image is rejected"
else
    pass "wrong expected release image is rejected"
fi

# Verify the committed public key, detached metadata signatures, and signed tag.
verify_home="$tmp/verify-gnupg"
mkdir -m 700 "$verify_home"
GNUPGHOME="$verify_home" gpg --batch --import "$repo_root/docs/keys/openssl-wasm-release.asc" >/dev/null 2>&1 || true
if GNUPGHOME="$verify_home" gpg --batch --list-keys B2F8DF290EC002EAF073BA0A32499492B4926B1A >/dev/null 2>&1; then
    pass "release public key imports"
    verified=1
    for file in SHA256SUMS build.json provenance.json sbom.json; do
        if ! gpgv --keyring "$verify_home/pubring.kbx" "$artifact/$file.asc" "$artifact/$file" >/dev/null 2>&1; then
            verified=0
        fi
    done
    if (( verified == 1 )); then
        pass "committed release signatures verify"
    else
        fail "committed release signatures verify"
    fi
    if GNUPGHOME="$verify_home" git -C "$repo_root" tag -v "v${package_version}-signed" >/dev/null 2>&1; then
        pass "signed release pointer verifies"
    else
        fail "signed release pointer verifies"
    fi
    release_commit="$(git -C "$repo_root" rev-parse "v${package_version}^{commit}" 2>/dev/null || true)"
    signed_commit="$(git -C "$repo_root" rev-parse "v${package_version}-signed^{commit}" 2>/dev/null || true)"
    if [[ -n "$release_commit" && "$release_commit" == "$signed_commit" ]]; then
        pass "signed pointer targets release commit"
    else
        fail "signed pointer targets release commit"
    fi
else
    fail "release public key imports"
fi

# Exercise the release-guard happy path in a clean temporary repository.
guard_repo="$tmp/guard-repo"
guard_bin="$tmp/guard-bin"
mkdir -p "$guard_repo/bin" "$guard_repo/test" "$guard_bin"
cp -R "$artifact" "$guard_repo/bin/$ref"
cp -R "$repo_root/src" "$guard_repo/src"
cp -R "$repo_root/test/." "$guard_repo/test/"
cp "$repo_root/package.json" "$guard_repo/package.json"
cat >"$guard_bin/npm" <<'EOF'
#!/usr/bin/env bash
set -euo pipefail
echo "$*" >>"${NPM_TEST_LOG:-/dev/null}"
if [[ "${NPM_FAIL_TEST:-0}" == "1" && "$1" == "test" ]]; then
    exit 1
fi
case "$1" in
    pack)
        destination=""
        previous=""
        for arg in "$@"; do
            if [[ "$previous" == "--pack-destination" ]]; then destination="$arg"; fi
            previous="$arg"
        done
        [[ -n "$destination" ]] || exit 1
        mkdir -p "$destination"
        version="$(node -p 'require("./package.json").version')"
        : >"$destination/openssl-wasm-$version.tgz"
        ;;
    install)
        mkdir -p node_modules/openssl-wasm
        ;;
esac
exit 0
EOF
chmod +x "$guard_bin/npm"
git -C "$guard_repo" init -q
git -C "$guard_repo" -c user.email=test@example.invalid -c user.name=Test add -A
git -C "$guard_repo" -c user.email=test@example.invalid -c user.name=Test commit -qm release
git -C "$guard_repo" -c user.email=test@example.invalid -c user.name=Test tag -a "v$package_version" -m "Test release"
guard_commit="$(sed -n 's/.*"commit": "\([^"]*\)".*/\1/p' "$artifact/build.json" | head -n 1)"
guard_image="$(sed -n 's/.*"imageId": "\([^"]*\)".*/\1/p' "$artifact/provenance.json" | head -n 1)"
guard_log="$tmp/npm-guard.log"
: >"$guard_log"
if PATH="$guard_bin:$PATH" NPM_TEST_LOG="$guard_log" EXPECTED_RELEASE_COMMIT="$guard_commit" EXPECTED_RELEASE_IMAGE_ID="$guard_image" "$guard_repo/src/release-guard.sh" >/dev/null 2>&1; then
    pass "release guard success path"
else
    fail "release guard success path"
fi
if grep -qx "test" "$guard_log" && grep -qx "run test:site" "$guard_log" && grep -qx "run test:smoke" "$guard_log"; then
    pass "release guard invokes test gates"
else
    fail "release guard invokes test gates"
fi
if PATH="$guard_bin:$PATH" NPM_FAIL_TEST=1 EXPECTED_RELEASE_COMMIT="$guard_commit" EXPECTED_RELEASE_IMAGE_ID="$guard_image" "$guard_repo/src/release-guard.sh" >/dev/null 2>&1; then
    fail "release guard propagates a failing test gate"
else
    pass "release guard propagates a failing test gate"
fi

git -C "$guard_repo" tag -d "v$package_version" >/dev/null 2>&1 || true
git -C "$guard_repo" tag "v$package_version"
if PATH="$guard_bin:$PATH" EXPECTED_RELEASE_COMMIT="$guard_commit" EXPECTED_RELEASE_IMAGE_ID="$guard_image" "$guard_repo/src/release-guard.sh" >/dev/null 2>&1; then
    fail "lightweight release tag is rejected"
else
    pass "lightweight release tag is rejected"
fi
git -C "$guard_repo" tag -d "v$package_version" >/dev/null 2>&1 || true
git -C "$guard_repo" -c user.email=test@example.invalid -c user.name=Test tag -a "v3x5y10" -m "Decoy tag"
if PATH="$guard_bin:$PATH" EXPECTED_RELEASE_COMMIT="$guard_commit" EXPECTED_RELEASE_IMAGE_ID="$guard_image" "$guard_repo/src/release-guard.sh" >/dev/null 2>&1; then
    fail "decoy tag does not satisfy the release version"
else
    pass "decoy tag does not satisfy the release version"
fi
unset GNUPGHOME

if (( failures > 0 )); then
    echo "$failures release test(s) failed" >&2
    exit 1
fi
echo "All $passes release tests passed"
