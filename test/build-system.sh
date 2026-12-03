#!/usr/bin/env bash
set -euo pipefail

repo_root="$(cd "$(dirname "$0")/.." && pwd)"
# shellcheck source=../src/lib.sh
source "$repo_root/src/lib.sh"

tmp="$(mktemp -d "${TMPDIR:-/tmp}/openssl-wasm-build-system.XXXXXX")"
trap 'rm -rf "$tmp"' EXIT

write_prov() {
    local dir="$1" ref="$2" commit="$3" sbom_sha
    sbom_sha="$(sha256_file "$dir/sbom.json")" || return 1
    printf '{\n  "imageId": "sha256:0000000000000000000000000000000000000000000000000000000000000000",\n  "sbom": "sbom.json",\n  "sbomSha256": "%s",\n  "ref": "%s",\n  "commit": "%s",\n  "variant": "wasm"\n}\n' \
        "$sbom_sha" "$ref" "$commit" >"$dir/provenance.json"
}


passes=0
failures=0

pass() {
    passes=$((passes + 1))
    echo "PASS $1"
}

fail() {
    failures=$((failures + 1))
    echo "FAIL $1" >&2
}

# Output names must distinguish refs that flatten to the same text.
flattened="$(output_name "feature/foo")"
plain="$(output_name "feature-foo")"
if [[ "$flattened" == feature-foo-* && "$flattened" != "$plain" ]]; then
    pass "sanitized output-name collision handling"
else
    fail "sanitized output-name collision handling: $flattened vs $plain"
fi

if [[ "$(output_name "OpenSSL_1_1_1-stable")" == "OpenSSL_1_1_1-stable" ]]; then
    pass "stable output names are unchanged"
else
    fail "stable output names are unchanged"
fi

if [[ "$(expected_version_for_ref "openssl-3.1.0")" == "3.1.0" \
    && "$(expected_version_for_ref "OpenSSL_1_1_1-stable")" == "1.1.1" \
    && "$(expected_version_for_ref "OpenSSL_1_1_1")" == "1.1.1" \
    && "$(expected_version_for_ref "OpenSSL_1_0_2u")" == "1.0.2u" ]]; then
    pass "expected-version derivation"
else
    fail "expected-version derivation"
fi

if [[ "$(format_epoch 1796083200)" == "2026-12-01T00:00:00Z" ]]; then
    pass "source-date epoch formatting"
else
    fail "source-date epoch formatting"
fi

# A live lock must block a second acquisition and be removable.
live_lock="$tmp/lock-live"
acquire_lock "$live_lock"
if acquire_lock "$live_lock" 2>/dev/null; then
    fail "live lock blocks a second build"
else
    pass "live lock blocks a second build"
fi
release_lock "$live_lock"

# A freshly created lock without pid/created metadata is not immediately stale.
fresh_lock="$tmp/lock-fresh"
mkdir -p "$fresh_lock"
if acquire_lock "$fresh_lock" 2>/dev/null; then
    fail "fresh uninitialized lock is not treated as stale"
else
    pass "fresh uninitialized lock is not treated as stale"
fi
rm -rf "$fresh_lock"

# An empty pid file is a transient initialization state, not stale.
empty_pid_lock="$tmp/lock-empty-pid"
mkdir -p "$empty_pid_lock"
: >"$empty_pid_lock/pid"
if acquire_lock "$empty_pid_lock" 2>/dev/null; then
    fail "empty-pid lock is not treated as stale"
else
    pass "empty-pid lock is not treated as stale"
fi
rm -rf "$empty_pid_lock"

# A lock owned by a dead PID is stale.
dead_lock="$tmp/lock-dead"
mkdir -p "$dead_lock"
printf '999999\n' >"$dead_lock/pid"
printf 'old\n' >"$dead_lock/start"
if acquire_lock "$dead_lock" 2>/dev/null; then
    pass "dead-PID lock is reclaimed"
    release_lock "$dead_lock"
else
    fail "dead-PID lock is reclaimed"
fi

# A live PID with a different start time is a reused PID, so it is stale.
reuse_lock="$tmp/lock-reuse"
mkdir -p "$reuse_lock"
printf '%s\n' "$$" >"$reuse_lock/pid"
printf 'not-the-real-start\n' >"$reuse_lock/start"
if acquire_lock "$reuse_lock" 2>/dev/null; then
    pass "PID-reuse lock is reclaimed"
    release_lock "$reuse_lock"
else
    fail "PID-reuse lock is reclaimed"
fi

# A lock with no PID becomes stale after the configured timeout.
old_lock="$tmp/lock-old"
mkdir -p "$old_lock"
printf '%s\n' "$(( $(date +%s) - 1000 ))" >"$old_lock/created"
if LOCK_STALE_SECONDS=1 acquire_lock "$old_lock" 2>/dev/null; then
    pass "old lock without PID is reclaimed"
    release_lock "$old_lock"
else
    fail "old lock without PID is reclaimed"
fi

# Stale temp/stage/failed-log directories are collected, but recovery
# backups are not.
gc_dir="$tmp/gc"
mkdir -p "$gc_dir/.build-old" "$gc_dir/.stage-old" "$gc_dir/.failed-logs-old" \
    "$gc_dir/.old-backup" "$gc_dir/.build-fresh"
touch -t 202001010000 \
    "$gc_dir/.build-old" "$gc_dir/.stage-old" \
    "$gc_dir/.failed-logs-old" "$gc_dir/.old-backup"
TEMP_MAX_AGE_MINUTES=60 cleanup_stale_temp "$gc_dir"
if [[ ! -e "$gc_dir/.build-old" \
    && ! -e "$gc_dir/.stage-old" \
    && ! -e "$gc_dir/.failed-logs-old" \
    && -e "$gc_dir/.old-backup" \
    && -e "$gc_dir/.build-fresh" ]]; then
    pass "stale temp cleanup preserves recovery backups"
else
    fail "stale temp cleanup preserves recovery backups"
fi

# Stale locks are collected; live locks are preserved.
cleanup_locks_dir="$tmp/locks"
mkdir -p "$cleanup_locks_dir/.lock-dead"
printf '999999\n' >"$cleanup_locks_dir/.lock-dead/pid"
live_lock_dir="$cleanup_locks_dir/.lock-live"
acquire_lock "$live_lock_dir"
cleanup_stale_locks "$cleanup_locks_dir"
if [[ ! -e "$cleanup_locks_dir/.lock-dead" && -e "$live_lock_dir" ]]; then
    pass "stale lock cleanup preserves live locks"
else
    fail "stale lock cleanup preserves live locks"
fi
release_lock "$live_lock_dir"

# Artifact checksums detect corruption.
artifact="$tmp/artifact"
mkdir -p "$artifact"
printf 'js\n' >"$artifact/openssl.js"
printf 'wasm\n' >"$artifact/openssl.wasm"
write_artifact_metadata "$artifact" "test-ref" "0123456789abcdef0123456789abcdef01234567" \
    "3.1.74" "3d6d8ee910466516a53e665b86458faa81dae9ba" "20261201T000000Z" "1796083200"
if verify_artifact "$artifact" \
    && [[ -f "$artifact/build.json" && -f "$artifact/SHA256SUMS" ]] \
    && grep -q '"emsdkVersion": "3.1.74"' "$artifact/build.json" \
    && grep -q '"platform": "linux-generic32"' "$artifact/build.json" \
    && grep -q '"config": "/usr/local/ssl/openssl.cnf"' "$artifact/build.json" \
    && grep -q '"builtAt": "2026-12-01T00:00:00Z"' "$artifact/build.json"; then
    pass "artifact metadata and checksums"
else
    fail "artifact metadata and checksums"
fi

printf 'tampered\n' >"$artifact/openssl.wasm"
if verify_artifact "$artifact"; then
    fail "corrupt artifact is rejected"
else
    pass "corrupt artifact is rejected"
fi
write_artifact_metadata "$artifact" "test-ref" "0123456789abcdef0123456789abcdef01234567"

head -n 1 "$artifact/SHA256SUMS" >"$artifact/SHA256SUMS.partial"
mv "$artifact/SHA256SUMS.partial" "$artifact/SHA256SUMS"
if verify_artifact "$artifact"; then
    fail "partial SHA256SUMS is rejected"
else
    pass "partial SHA256SUMS is rejected"
fi
write_artifact_metadata "$artifact" "test-ref" "0123456789abcdef0123456789abcdef01234567"

cp "$artifact/build.json" "$artifact/build.json.good"
printf '{"opensslJsSha256": "wrong"}\n' >"$artifact/build.json"
if verify_artifact "$artifact"; then
    fail "build.json mismatch is rejected"
else
    pass "build.json mismatch is rejected"
fi
mv "$artifact/build.json.good" "$artifact/build.json"

# A WASM2JS artifact has no separate .wasm file.
wasm2js_artifact="$tmp/wasm2js"
mkdir -p "$wasm2js_artifact"
printf 'wasm2js-js\n' >"$wasm2js_artifact/openssl.js"
write_artifact_metadata "$wasm2js_artifact" "wasm2js-ref" "commit" \
    "3.1.74" "emsdk-commit" "snapshot" "1796083200" "wasm2js"
if verify_artifact "$wasm2js_artifact" "wasm2js" && ! verify_artifact "$wasm2js_artifact"; then
    pass "wasm2js artifact verification"
else
    fail "wasm2js artifact verification"
fi

# Promotion replaces both files together and removes the backup.
promote_parent="$tmp/promote"
out_dir="$promote_parent/ref"
stage_dir="$promote_parent/.stage-ref.1"
mkdir -p "$out_dir" "$stage_dir"
printf 'old-js\n' >"$out_dir/openssl.js"
printf 'old-wasm\n' >"$out_dir/openssl.wasm"
write_artifact_metadata "$out_dir" "old-ref" "old-commit"
printf 'new-js\n' >"$stage_dir/openssl.js"
printf 'new-wasm\n' >"$stage_dir/openssl.wasm"
write_artifact_metadata "$stage_dir" "new-ref" "new-commit"
if promote_artifact "$stage_dir" "$out_dir" "$promote_parent" "ref" \
    && [[ "$(cat "$out_dir/openssl.js")" == "new-js" ]] \
    && [[ "$(cat "$out_dir/openssl.wasm")" == "new-wasm" ]] \
    && ! compgen -G "$promote_parent/.old-ref-*" >/dev/null; then
    pass "artifact promotion replaces the pair"
else
    fail "artifact promotion replaces the pair"
fi

# A missing/invalid stage must not destroy the current artifact.
bad_stage="$promote_parent/.stage-ref.missing"
if promote_artifact "$bad_stage" "$out_dir" "$promote_parent" "ref" 2>/dev/null; then
    fail "invalid stage is rejected"
else
    pass "invalid stage is rejected"
fi
if [[ "$(cat "$out_dir/openssl.js")" == "new-js" ]]; then
    pass "invalid stage leaves the current artifact intact"
else
    fail "invalid stage leaves the current artifact intact"
fi

# Crash recovery restores a backup when the current directory is missing.
recover_parent="$tmp/recover"
recover_out="$recover_parent/ref"
recover_backup="$recover_parent/.old-ref-123"
mkdir -p "$recover_backup"
printf 'recovered-js\n' >"$recover_backup/openssl.js"
printf 'recovered-wasm\n' >"$recover_backup/openssl.wasm"
write_artifact_metadata "$recover_backup" "recovered-ref" "recovered-commit"
recover_artifact "$recover_out" "$recover_parent" "ref"
if [[ -f "$recover_out/openssl.js" \
    && "$(cat "$recover_out/openssl.js")" == "recovered-js" \
    && ! -e "$recover_backup" ]]; then
    pass "crash recovery restores a missing artifact"
else
    fail "crash recovery restores a missing artifact"
fi

# A corrupt newest backup must not replace a valid older backup.
recover2_parent="$tmp/recover-corrupt-newest"
recover2_out="$recover2_parent/ref"
recover2_new="$recover2_parent/.old-ref-999"
recover2_old="$recover2_parent/.old-ref-111"
mkdir -p "$recover2_new" "$recover2_old"
printf 'corrupt-js\n' >"$recover2_new/openssl.js"
printf 'corrupt-wasm\n' >"$recover2_new/openssl.wasm"
write_artifact_metadata "$recover2_new" "corrupt-ref" "corrupt-commit"
printf 'valid-js\n' >"$recover2_old/openssl.js"
printf 'valid-wasm\n' >"$recover2_old/openssl.wasm"
write_artifact_metadata "$recover2_old" "valid-ref" "valid-commit"
printf 'corrupt\n' >"$recover2_new/openssl.wasm"
recover_artifact "$recover2_out" "$recover2_parent" "ref"
if [[ "$(cat "$recover2_out/openssl.js")" == "valid-js" \
    && "$(cat "$recover2_out/openssl.wasm")" == "valid-wasm" ]]; then
    pass "corrupt newest backup is skipped"
else
    fail "corrupt newest backup is skipped"
fi

# Recovery ignores backups whose build.json ref does not match the requested ref.
scope_parent="$tmp/recover-ref-scope"
scope_out="$scope_parent/ref"
scope_backup="$scope_parent/.old-ref-777"
scope_stage="$scope_parent/.stage-ref.real1"
mkdir -p "$scope_backup" "$scope_stage"
printf 'other-js\n' >"$scope_backup/openssl.js"
printf 'other-wasm\n' >"$scope_backup/openssl.wasm"
write_artifact_metadata "$scope_backup" "other-ref" "other-commit"
printf 'partial\n' >"$scope_stage/openssl.js"
recover_artifact "$scope_out" "$scope_parent" "ref" "wasm" "ref"
if [[ ! -e "$scope_out" && -e "$scope_backup" && ! -e "$scope_stage" ]]; then
    pass "recovery is ref-scoped and cleans real stage dirs"
else
    fail "recovery is ref-scoped and cleans real stage dirs"
fi
rm -rf "$scope_parent"

# A failure during the final promotion rename restores the previous artifact.
rollback_parent="$tmp/rollback"
rollback_out="$rollback_parent/ref"
rollback_stage="$rollback_parent/.stage-ref.1"
fake_bin="$tmp/fake-bin"
mkdir -p "$rollback_out" "$rollback_stage" "$fake_bin"
printf 'old-js\n' >"$rollback_out/openssl.js"
printf 'old-wasm\n' >"$rollback_out/openssl.wasm"
write_artifact_metadata "$rollback_out" "old-ref" "old-commit"
printf 'new-js\n' >"$rollback_stage/openssl.js"
printf 'new-wasm\n' >"$rollback_stage/openssl.wasm"
write_artifact_metadata "$rollback_stage" "new-ref" "new-commit"
real_mv="$(command -v mv)"
cat >"$fake_bin/mv" <<'EOF'
#!/bin/sh
count_file="${MV_COUNT_FILE:?}"
count="$(cat "$count_file" 2>/dev/null || echo 0)"
count=$((count + 1))
printf '%s\n' "$count" >"$count_file"
if [ "$count" = "2" ]; then
    exit 1
fi
exec "${REAL_MV:?}" "$@"
EOF
chmod +x "$fake_bin/mv"
if PATH="$fake_bin:$PATH" REAL_MV="$real_mv" MV_COUNT_FILE="$tmp/mv-count" \
    promote_artifact "$rollback_stage" "$rollback_out" "$rollback_parent" "ref"; then
    fail "failed promotion rolls back"
else
    pass "failed promotion rolls back"
fi
if [[ "$(cat "$rollback_out/openssl.js")" == "old-js" \
    && "$(cat "$rollback_out/openssl.wasm")" == "old-wasm" ]]; then
    pass "failed promotion preserves the previous artifact"
else
    fail "failed promotion preserves the previous artifact"
fi

# A checksum failure after the final rename restores the previous artifact.
checksum_parent="$tmp/checksum-rollback"
checksum_out="$checksum_parent/ref"
checksum_stage="$checksum_parent/.stage-ref.1"
checksum_bin="$tmp/checksum-bin"
mkdir -p "$checksum_out" "$checksum_stage" "$checksum_bin"
printf 'old-js\n' >"$checksum_out/openssl.js"
printf 'old-wasm\n' >"$checksum_out/openssl.wasm"
write_artifact_metadata "$checksum_out" "old-ref" "old-commit"
printf 'new-js\n' >"$checksum_stage/openssl.js"
printf 'new-wasm\n' >"$checksum_stage/openssl.wasm"
write_artifact_metadata "$checksum_stage" "new-ref" "new-commit"
real_mv="$(command -v mv)"
cat >"$checksum_bin/mv" <<'EOF'
#!/bin/sh
count_file="${MV_COUNT_FILE:?}"
count="$(cat "$count_file" 2>/dev/null || echo 0)"
count=$((count + 1))
printf '%s\n' "$count" >"$count_file"
"${REAL_MV:?}" "$@"
rc=$?
if [ "$count" = "2" ] && [ -d "$2" ]; then
    printf 'corrupt\n' >"$2/openssl.wasm"
fi
exit "$rc"
EOF
chmod +x "$checksum_bin/mv"
if PATH="$checksum_bin:$PATH" REAL_MV="$real_mv" MV_COUNT_FILE="$tmp/checksum-mv-count" \
    promote_artifact "$checksum_stage" "$checksum_out" "$checksum_parent" "ref"; then
    fail "post-promotion checksum failure rolls back"
else
    pass "post-promotion checksum failure rolls back"
fi
if [[ "$(cat "$checksum_out/openssl.js")" == "old-js" \
    && "$(cat "$checksum_out/openssl.wasm")" == "old-wasm" ]]; then
    pass "post-promotion checksum failure preserves the previous artifact"
else
    fail "post-promotion checksum failure preserves the previous artifact"
fi

# Corrupt current artifacts are replaced from a valid recovery backup.
corrupt_parent="$tmp/corrupt-recover"
corrupt_out="$corrupt_parent/ref"
corrupt_backup="$corrupt_parent/.old-ref-456"
mkdir -p "$corrupt_out" "$corrupt_backup"
printf 'bad-js\n' >"$corrupt_out/openssl.js"
printf 'bad-wasm\n' >"$corrupt_out/openssl.wasm"
write_artifact_metadata "$corrupt_out" "bad-ref" "bad-commit"
printf 'good-js\n' >"$corrupt_backup/openssl.js"
printf 'good-wasm\n' >"$corrupt_backup/openssl.wasm"
write_artifact_metadata "$corrupt_backup" "good-ref" "good-commit"
printf 'corrupt\n' >"$corrupt_out/openssl.wasm"
recover_artifact "$corrupt_out" "$corrupt_parent" "ref"
if [[ "$(cat "$corrupt_out/openssl.js")" == "good-js" \
    && "$(cat "$corrupt_out/openssl.wasm")" == "good-wasm" ]]; then
    pass "corrupt current artifact is recovered from backup"
else
    fail "corrupt current artifact is recovered from backup"
fi


# SBOM and provenance bindings reject inconsistent metadata.
sbom_dir="$tmp/sbom-provenance"
mkdir -p "$sbom_dir"
printf 'js\n' >"$sbom_dir/openssl.js"
printf 'wasm\n' >"$sbom_dir/openssl.wasm"
write_artifact_metadata "$sbom_dir" "sbom-ref" "0123456789abcdef0123456789abcdef01234567"
write_prov "$sbom_dir" "sbom-ref" "0123456789abcdef0123456789abcdef01234567"
if verify_artifact "$sbom_dir" && verify_provenance "$sbom_dir"; then
    pass "SBOM and provenance verify"
else
    fail "SBOM and provenance verify"
fi

printf 'tampered\n' >>"$sbom_dir/sbom.json"
if verify_provenance "$sbom_dir"; then
    fail "tampered SBOM is rejected"
else
    pass "tampered SBOM is rejected"
fi

write_artifact_metadata "$sbom_dir" "sbom-ref" "0123456789abcdef0123456789abcdef01234567"
write_prov "$sbom_dir" "wrong-ref" "0123456789abcdef0123456789abcdef01234567"
if verify_provenance "$sbom_dir"; then
    fail "provenance ref mismatch is rejected"
else
    pass "provenance ref mismatch is rejected"
fi

write_artifact_metadata "$sbom_dir" "sbom-ref" "0123456789abcdef0123456789abcdef01234567"
rm -f "$sbom_dir/sbom.json"
if verify_provenance "$sbom_dir"; then
    fail "missing SBOM is rejected"
else
    pass "missing SBOM is rejected"
fi

# file_mtime prefers GNU stat and falls back to BSD stat.
mtime_bin="$tmp/mtime-bin"
mkdir -p "$mtime_bin"
cat >"$mtime_bin/stat" <<'EOF'
#!/bin/sh
if [ "$1" = "-c" ]; then
    printf '1234567890\n'
    exit 0
fi
exit 1
EOF
chmod +x "$mtime_bin/stat"
if PATH="$mtime_bin:$PATH" file_mtime "$tmp" | grep -qx '1234567890'; then
    pass "file_mtime uses GNU stat"
else
    fail "file_mtime uses GNU stat"
fi
if [[ "$(file_mtime "$tmp")" =~ ^[0-9]+$ ]]; then
    pass "file_mtime falls back to BSD stat"
else
    fail "file_mtime falls back to BSD stat"
fi

expected_tests=34
if (( passes != expected_tests )); then
    echo "error: expected $expected_tests build-system tests, ran $passes" >&2
    exit 1
fi

if (( failures > 0 )); then
    echo "$failures build-system test(s) failed" >&2
    exit 1
fi

echo "All $passes build-system tests passed"
