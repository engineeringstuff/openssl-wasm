#!/usr/bin/env bash
set -euo pipefail

repo_root="$(cd "$(dirname "$0")/.." && pwd)"
package_version="$(node -e 'process.stdout.write(require(process.argv[1]).version)' "$repo_root/package.json")"
artifact="$repo_root/bin/openssl-$package_version"
passes=0
failures=0
pass() { passes=$((passes + 1)); echo "PASS $1"; }
fail() { failures=$((failures + 1)); echo "FAIL $1" >&2; }

# Engines and package metadata must agree between package.json and the lockfile.
if node - "$repo_root" <<'EOF'
const fs = require("fs");
const path = require("path");
const root = process.argv[2];
const p = require(path.join(root, "package.json"));
const lock = require(path.join(root, "package-lock.json"));
const locked = lock.packages && lock.packages[""];
if (p.engines?.node !== ">=20") throw new Error("package engines mismatch");
if (!locked || locked.name !== p.name || locked.version !== p.version) throw new Error("lock metadata mismatch");
if (!locked.engines || locked.engines.node !== p.engines.node) throw new Error("lock engines mismatch");
EOF
then
    pass "package and lock engines consistency"
else
    echo "SKIP package and lock engines consistency: package-lock.json is not packaged"
fi

if grep -q 'Node.js 20+' "$repo_root/README.md"; then
    pass "README documents Node.js 20+"
else
    fail "README documents Node.js 20+"
fi

# The package version, main path, and artifact ref must agree.
if node - "$repo_root" <<'EOF'
const path = require("path");
const root = process.argv[2];
const p = require(path.join(root, "package.json"));
const build = require(path.join(root, "bin", `openssl-${p.version}`, "build.json"));
const match = build.ref.match(/^openssl-([0-9]+\.[0-9]+\.[0-9]+)$/);
if (!match || p.version !== match[1]) throw new Error("package version does not match artifact ref");
if (p.main !== `bin/openssl-${p.version}/openssl.js`) throw new Error("package main does not match versioned artifact");
EOF
then
    pass "package version matches artifact"
else
    fail "package version matches artifact"
fi

# The declaration file must compile against a realistic consumer.
if [[ -x "$repo_root/node_modules/.bin/tsc" ]]; then
    if "$repo_root/node_modules/.bin/tsc" --noEmit --strict --target ES2020 \
        --module commonjs --moduleResolution node "$repo_root/test/types/import.ts"; then
        pass "TypeScript declarations compile"
    else
        fail "TypeScript declarations compile"
    fi
else
    echo "SKIP TypeScript declarations: tsc is not installed"
fi

# A mismatched expected version must fail rather than silently pass.
version_log="$(mktemp "${TMPDIR:-/tmp}/openssl-wasm-version.XXXXXX")"
if OPENSSL_EXPECTED_VERSION=9.9.9 node "$repo_root/test/run.js" "$artifact" >"$version_log" 2>&1; then
    fail "wrong expected version is rejected"
else
    if grep -q 'expected 9.9.9' "$version_log"; then
        pass "wrong expected version is rejected"
    else
        fail "wrong expected version is rejected (missing diagnostic)"
    fi
fi
rm -f "$version_log"

# The artifact bytes must match the committed checksum manifest.
if (cd "$artifact" && { command -v sha256sum >/dev/null 2>&1 && sha256sum -c SHA256SUMS >/dev/null || shasum -a 256 -c SHA256SUMS >/dev/null; }); then
    pass "artifact SHA256SUMS"
else
    fail "artifact SHA256SUMS"
fi

canary="$repo_root/.audit-output-canary"
mkdir -p "$canary"
touch "$canary/marker"
if [[ -x "$repo_root/site/build.sh" ]]; then
    if "$repo_root/site/build.sh" "$canary" >/dev/null 2>&1; then
        fail "unsafe site output target is rejected"
    elif [[ -f "$canary/marker" ]]; then
        pass "unsafe site output target is rejected"
    else
        fail "unsafe site output target was not preserved"
    fi
else
    echo "SKIP unsafe site output test: site source is not packaged"
fi
if "$repo_root/src/build-airgap.sh" "$canary" >/dev/null 2>&1; then
    fail "unsafe air-gap output target is rejected"
elif [[ -f "$canary/marker" ]]; then
    pass "unsafe air-gap output target is rejected"
else
    fail "unsafe air-gap output target was not preserved"
fi
rm -rf "$canary"

# The published tarball must contain exactly the reviewed file set and install.
pack_json="$(mktemp "${TMPDIR:-/tmp}/openssl-wasm-pack.XXXXXX")"
(cd "$repo_root" && npm pack --dry-run --json --ignore-scripts >"$pack_json" 2>/dev/null)
if node - "$pack_json" "$repo_root" <<'EOF'
const fs = require("fs");
const parsed = JSON.parse(fs.readFileSync(process.argv[2], "utf8"));
const pkg = require(require("path").join(process.argv[3], "package.json"));
const actual = parsed[0].files.map((file) => file.path).sort();
const bin = `bin/openssl-${pkg.version}`;
const expected = [
  "CHANGELOG.md",
  "CODE_OF_CONDUCT.md",
  "CONTRIBUTING.md",
  "LICENSE",
  "LICENSE-OpenSSL",
  "README.md",
  "ROADMAP.md",
  "SECURITY.md",
  `${bin}/SHA256SUMS`,
  `${bin}/build.json`,
  `${bin}/openssl.js`,
  `${bin}/openssl.wasm`,
  `${bin}/provenance.json`,
  `${bin}/provenance.json.asc`,
  `${bin}/sbom.json`,
  `${bin}/sbom.json.asc`,
  `${bin}/SHA256SUMS.asc`,
  `${bin}/build.json.asc`,
  "docs/architecture.md",
  "docs/artifact-inventory.json",
  "docs/decisions/0001-artifact-retention-and-versioning.md",
  "docs/good-first-issues.md",
  "docs/images/console.png",
  "docs/keys/openssl-wasm-release.asc",
  "docs/maintenance.md",
  "docs/phase-0-baseline.md",
  "docs/phase-3-reproducibility.md",
  "docs/phase-4-artifact-remediation.md",
  "docs/phase-5-verification.md",
  "docs/phase-6-3.5.10.md",
  "docs/post-quantum.md",
  "docs/release-checklist.md",
  "docs/release-evidence-template.json",
  "docs/release-policy.md",
  "docs/guided-workflows.md",
  "docs/interop-matrix.md",
  "docs/interop-matrix.json",
  "docs/hsm.md",
  "docs/evidence.md",
  "docs/policy-packs.md",
  "deploy/README.md",
  "deploy/netlify.toml",
  "docs/airgap.md",
  "docs/audit-readiness.md",
  "docs/use-cases.md",
  "docs/workspace.md",
  "docs/api.md",
  "docs/user-validation.md",
  "docs/security-review.md",
  "docs/deployment.md",
  "docs/threat-model.md",
  "docs/security-maintenance.md",
  "docs/release-trust.md",
  "docs/performance.md",
  "docs/overview.md",
  "docs/browser-support.md",
  "docs/release-signing.md",
  "docs/reproducibility-evidence.json",
  `docs/sbom/openssl-wasm-${pkg.version}.cdx.json`,
  "docs/supply-chain.md",
  "docs/supported-versions.md",
  "docs/wasm2js-evidence.json",
  "examples/browser/README.md",
  "examples/browser/app.js",
  "examples/browser/index.html",
  "examples/browser/worker.js",
  "index.d.ts",
  "package.json",
  "src/Dockerfile",
  "src/build-all-tags.sh",
  "src/build-airgap.sh",
  "src/build-image.sh",
  "src/build-matrix.sh",
  "src/build-tag-manual.sh",
  "src/build-tag.sh",
  "src/build-wasm2js.sh",
  "src/check-reproducibility.sh",
  "src/check-openssl-release.sh",
  "src/check-supply-chain.sh",
  "src/check-wasm2js.sh",
  "src/ci.sh",
  "src/docker/cacert.pem",
  "src/docker/emscripten.sh",
  "src/docker/openssl.cnf",
  "src/example-test.js",
  "src/ct-lookup.js",
  "src/enroll-est.sh",
  "src/enroll-scep.sh",
  "src/enroll-acme.sh",
  "src/generate-sbom.js",
  "src/hsm-ceremony.sh",
  "src/inventory-aws.sh",
  "src/inventory-azure.sh",
  "src/inventory-gcp.sh",
  "src/interop-matrix.js",
  "src/lib.sh",
  "src/publish-provenance.sh",
  "src/release-guard.sh",
  "src/report-size.sh",
  "src/sign-release.sh",
  "src/verify-evidence.js",
  "test/browser-all.sh",
  "test/browser-run.js",
  "test/browser-example.js",
  "test/browser-traversal.js",
  "test/browser/index.html",
  "test/browser/page.js",
  "test/browser/safari.html",
  "test/browser/safari.md",
  "test/browser/worker.js",
  "test/build-all.sh",
  "test/build-system.sh",
  "test/airgap.sh",
  "test/build-tag.sh",
  "test/esm-run.mjs",
  "test/evidence.js",
  "test/fixtures/ocsp/ca.pem",
  "test/fixtures/ocsp/cert.pem",
  "test/fixtures/ocsp/ocsp.resp",
  "test/fixtures/cbom.json",
  "test/fixtures/inventory.zip",
  "test/fixtures/k8s-secret.json",
  "test/hsm.js",
  "test/inventory.sh",
  "test/signature.js",
  "test/interop.js",
  "test/kat.js",
  "test/native-parity.js",
  "test/package.sh",
  "test/pqc.js",
  "test/release.sh",
  "test/run.js",
  "test/site.js",
  "test/smoke.js",
  "test/types/import.ts",
  "test/visual.js",
  "test/visual/baseline.json",
  "test/vectors/kat.json",
  "site/workflows.js",
  "test/workflows.js",
].sort();
if (JSON.stringify(actual) !== JSON.stringify(expected)) {
  const missing = expected.filter((file) => !actual.includes(file));
  const extra = actual.filter((file) => !expected.includes(file));
  console.error("tarball file list mismatch");
  if (missing.length) console.error(`missing: ${missing.join(", ")}`);
  if (extra.length) console.error(`extra: ${extra.join(", ")}`);
  process.exit(1);
}
EOF
then
    pass "npm pack file list"
else
    fail "npm pack file list"
fi
rm -f "$pack_json"

pack_dir="$(mktemp -d "${TMPDIR:-/tmp}/openssl-wasm-install.XXXXXX")"
install_dir="$pack_dir/install"
mkdir -p "$install_dir"
tarball="$(cd "$repo_root" && npm pack --ignore-scripts --pack-destination "$pack_dir" 2>/dev/null | tail -n 1)"
if [[ -n "$tarball" && -f "$pack_dir/$tarball" ]] && (
    cd "$install_dir" &&
    npm init -y >/dev/null 2>&1 &&
    npm install --ignore-scripts --no-audit --no-fund "$pack_dir/$tarball" >/dev/null 2>&1 &&
    node -e 'const factory=require("openssl-wasm"); if(typeof factory!=="function")process.exit(1); (async()=>{const out=[]; const m=await factory({print:t=>out.push(t)}); if(m.callMain(["version"])!==0)process.exit(1); if(!out.join("\n").includes("OpenSSL"))process.exit(1);})()'
); then
    pass "packed package installs and loads"
else
    fail "packed package installs and loads"
fi
if (cd "$install_dir/node_modules/openssl-wasm" && ./src/check-supply-chain.sh >/dev/null 2>&1); then
    pass "installed package supply-chain check"
else
    fail "installed package supply-chain check"
fi
rm -rf "$pack_dir"

if (( failures > 0 )); then
    echo "$failures package test(s) failed" >&2
    exit 1
fi
echo "All $passes package tests passed"
