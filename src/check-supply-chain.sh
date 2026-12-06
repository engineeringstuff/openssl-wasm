#!/usr/bin/env bash
set -euo pipefail

cd "$(dirname "$0")"
source ./lib.sh

repo="$(cd .. && pwd)"
package_version="$(node -e 'process.stdout.write(require(process.argv[1]).version)' "$repo/package.json")"
package_main="$(node -e 'process.stdout.write(require(process.argv[1]).main)' "$repo/package.json")"
artifact_dir="$(cd "$repo" && cd "$(dirname "$package_main")" && pwd)"
snapshot="$(node -e 'process.stdout.write(require(process.argv[1]).ubuntuSnapshot)' "$artifact_dir/build.json")"
max_snapshot_days="${MAX_SNAPSHOT_AGE_DAYS:-180}"
max_ca_days="${MAX_CA_AGE_DAYS:-365}"

if ! verify_artifact "$artifact_dir"; then
    echo "error: artifact verification failed: $artifact_dir" >&2
    exit 1
fi
if ! verify_provenance "$artifact_dir"; then
    echo "error: provenance verification failed: $artifact_dir" >&2
    exit 1
fi
if [[ -n "${EXPECTED_RELEASE_COMMIT:-}" ]]; then
    actual_commit="$(sed -n 's/.*"commit": "\([^"]*\)".*/\1/p' "$artifact_dir/build.json" | head -n 1)"
    if [[ "$actual_commit" != "$EXPECTED_RELEASE_COMMIT" ]]; then
        echo "error: artifact commit $actual_commit does not match EXPECTED_RELEASE_COMMIT $EXPECTED_RELEASE_COMMIT" >&2
        exit 1
    fi
fi
if [[ -n "${EXPECTED_RELEASE_IMAGE_ID:-}" ]]; then
    actual_image="$(sed -n 's/.*"imageId": "\([^"]*\)".*/\1/p' "$artifact_dir/provenance.json" | head -n 1)"
    if [[ "$actual_image" != "$EXPECTED_RELEASE_IMAGE_ID" ]]; then
        echo "error: artifact image ID $actual_image does not match EXPECTED_RELEASE_IMAGE_ID $EXPECTED_RELEASE_IMAGE_ID" >&2
        exit 1
    fi
fi

node - "$snapshot" "$max_snapshot_days" <<'EOF'
const snapshot = process.argv[2];
const maxDays = Number(process.argv[3]);
if (!Number.isFinite(maxDays) || maxDays <= 0) {
  console.error(`invalid MAX_SNAPSHOT_AGE_DAYS: ${process.argv[3]}`);
  process.exit(1);
}
const match = snapshot.match(/^(\d{4})(\d{2})(\d{2})T/);
if (!match) {
  console.error(`invalid snapshot timestamp: ${snapshot}`);
  process.exit(1);
}
const date = Date.UTC(Number(match[1]), Number(match[2]) - 1, Number(match[3]));
const age = (Date.now() - date) / 86400000;
if (age < 0) {
  console.error(`snapshot ${snapshot} is in the future`);
  process.exit(1);
}
if (age > maxDays) {
  console.error(`snapshot ${snapshot} is ${age.toFixed(1)} days old (limit ${maxDays})`);
  process.exit(1);
}
console.log(`snapshot age: ${age.toFixed(1)} days`);
EOF

if git -C "$repo" rev-parse --is-inside-work-tree >/dev/null 2>&1; then
    ca_epoch="$(git -C "$repo" log -1 --format=%ct -- src/docker/cacert.pem 2>/dev/null || true)"
    if [[ -n "$ca_epoch" ]]; then
        if ! [[ "$max_ca_days" =~ ^[0-9]+$ ]]; then
            echo "error: MAX_CA_AGE_DAYS must be numeric" >&2
            exit 1
        fi
        now_epoch="$(date +%s)"
        if (( ca_epoch > now_epoch )); then
            echo "error: committed CA bundle timestamp is in the future" >&2
            exit 1
        fi
        ca_days=$(( ( now_epoch - ca_epoch ) / 86400 ))
        if (( ca_days > max_ca_days )); then
            echo "warning: committed CA bundle is ${ca_days} days old (limit ${max_ca_days})" >&2
            [[ "${STRICT_SUPPLY_CHAIN:-0}" == "1" ]] && exit 1
        else
            echo "CA bundle age: ${ca_days} days"
        fi
    fi
fi

sbom_file="$repo/docs/sbom/openssl-wasm-$package_version.cdx.json"
if [[ ! -f "$sbom_file" ]]; then
    echo "warning: SBOM is missing for the current package version" >&2
    [[ "${STRICT_SUPPLY_CHAIN:-0}" == "1" ]] && exit 1
else
    build_json="$artifact_dir/build.json"
    js_sha="$(sed -n 's/.*"opensslJsSha256": "\([^"]*\)".*/\1/p' "$build_json" | head -1)"
    wasm_sha="$(sed -n 's/.*"opensslWasmSha256": "\([^"]*\)".*/\1/p' "$build_json" | head -1)"
    ref="$(sed -n 's/.*"ref": "\([^"]*\)".*/\1/p' "$build_json" | head -1)"
    commit="$(sed -n 's/.*"commit": "\([^"]*\)".*/\1/p' "$build_json" | head -1)"
    if ! cmp -s "$artifact_dir/sbom.json" "$sbom_file"; then
        echo "error: docs SBOM is not the signed artifact SBOM" >&2
        exit 1
    fi
    echo "SBOM is byte-identical to the signed artifact SBOM"
fi

if [[ ! -f "$repo/package-lock.json" ]]; then
    echo "package-lock.json not installed; skipping lockfile pin check"
else
node - "$repo/package.json" "$repo/package-lock.json" <<'EOF'
const fs = require("fs");
const p = JSON.parse(fs.readFileSync(process.argv[2], "utf8"));
const lock = JSON.parse(fs.readFileSync(process.argv[3], "utf8"));
const root = lock.packages && lock.packages[""];
if (!p.devDependencies || p.devDependencies.playwright !== "1.65.2") {
  console.error("Playwright is not pinned to 1.65.2 in package.json");
  process.exit(1);
}
if (!root || !root.devDependencies || root.devDependencies.playwright !== "1.65.2") {
  console.error("Playwright is not pinned to 1.65.2 in package-lock.json");
  process.exit(1);
}
console.log("Playwright pin: 1.65.2 (package + lock)");
EOF
fi

if [[ ! -f "$repo/node_modules/playwright-core/browsers.json" ]]; then
    echo "Playwright browser metadata not installed; skipping revision check"
else
node - "$repo" <<'EOF'
const path = require("path");
const root = process.argv[2];
const expected = { chromium: "1255", firefox: "1572", webkit: "2388" };
let browsers;
try {
  browsers = require(path.join(root, "node_modules", "playwright-core", "browsers.json")).browsers;
} catch (error) {
  console.error(`unable to read Playwright browser metadata: ${error.message}`);
  process.exit(1);
}
for (const [name, revision] of Object.entries(expected)) {
  const entry = browsers.find((browser) => browser.name === name);
  if (!entry || entry.revision !== revision) {
    console.error(`Playwright ${name} revision mismatch: expected ${revision}, got ${entry ? entry.revision : "missing"}`);
    process.exit(1);
  }
}
console.log(`Playwright browser revisions: ${Object.entries(expected).map(([name, revision]) => `${name} ${revision}`).join(", ")}`);
EOF
fi

if command -v npm >/dev/null 2>&1 && [[ -f "$repo/package-lock.json" ]]; then
    audit_log="$(mktemp "${TMPDIR:-/tmp}/openssl-wasm-audit.XXXXXX")"
    if ! npm audit --audit-level=high >"$audit_log" 2>&1; then
        if grep -q 'ENOLOCK' "$audit_log"; then
            echo "npm audit: skipped (no lockfile in installed package)"
        else
            echo "warning: npm audit reported a high-severity issue" >&2
            [[ "${STRICT_SUPPLY_CHAIN:-0}" == "1" ]] && { rm -f "$audit_log"; exit 1; }
        fi
    else
        echo "npm audit: no high-severity dependency issues"
    fi
    rm -f "$audit_log"
else
    echo "npm audit: skipped (no package-lock.json)"
fi

if command -v gpg >/dev/null 2>&1; then
    key_home="$(mktemp -d "${TMPDIR:-/tmp}/openssl-wasm-gpg.XXXXXX")"
    chmod 700 "$key_home"
    if GNUPGHOME="$key_home" gpg --batch --import "$repo/docs/keys/openssl-wasm-release.asc" >/dev/null 2>&1; then
        expected_fingerprint="${EXPECTED_RELEASE_FINGERPRINT:-B2F8DF290EC002EAF073BA0A32499492B4926B1A}"
        actual_fingerprints="$(GNUPGHOME="$key_home" gpg --batch --with-colons --fingerprint 2>/dev/null | awk -F: '$1 == "fpr" { print $10 }')"
        actual_count="$(printf '%s\n' "$actual_fingerprints" | grep -c . || true)"
        if [[ "$actual_count" != "1" || "$actual_fingerprints" != "$expected_fingerprint" ]]; then
            echo "error: release keyring must contain exactly $expected_fingerprint (found: $actual_fingerprints)" >&2
            rm -rf "$key_home"
            exit 1
        fi
        signature_failed=0
        for file in SHA256SUMS build.json provenance.json sbom.json; do
            if [[ ! -f "$artifact_dir/$file.asc" ]]; then
                echo "error: missing detached signature: $artifact_dir/$file.asc" >&2
                signature_failed=1
            elif ! gpgv --keyring "$key_home/pubring.kbx" "$artifact_dir/$file.asc" "$artifact_dir/$file" >/dev/null 2>&1; then
                echo "error: signature verification failed: $artifact_dir/$file.asc" >&2
                signature_failed=1
            fi
        done
        rm -rf "$key_home"
        if (( signature_failed )); then
            exit 1
        fi
        echo "Release metadata signatures verified"
    else
        rm -rf "$key_home"
        echo "warning: could not import the project release key" >&2
        [[ "${STRICT_SUPPLY_CHAIN:-0}" == "1" ]] && exit 1
    fi
else
    echo "warning: gpg is unavailable; detached release signatures were not checked" >&2
    [[ "${STRICT_SUPPLY_CHAIN:-0}" == "1" ]] && exit 1
fi

echo "Supply-chain checks passed"
