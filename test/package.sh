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
    fail "package and lock engines consistency"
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
if "$repo_root/node_modules/.bin/tsc" --noEmit --strict --target ES2020 \
    --module commonjs --moduleResolution node "$repo_root/test/types/import.ts"; then
    pass "TypeScript declarations compile"
else
    fail "TypeScript declarations compile"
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

# The published tarball must contain exactly the reviewed file set.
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
  "docs/release-policy.md",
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
  "src/generate-sbom.js",
  "src/lib.sh",
  "src/release-guard.sh",
  "src/sign-release.sh",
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
  "test/build-tag.sh",
  "test/esm-run.mjs",
  "test/package.sh",
  "test/pqc.js",
  "test/release.sh",
  "test/run.js",
  "test/site.js",
  "test/smoke.js",
  "test/types/import.ts",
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

if (( failures > 0 )); then
    echo "$failures package test(s) failed" >&2
    exit 1
fi
echo "All $passes package tests passed"
