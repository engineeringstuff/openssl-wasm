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

node - "$snapshot" "$max_snapshot_days" <<'EOF'
const snapshot = process.argv[2];
const maxDays = Number(process.argv[3]);
const match = snapshot.match(/^(\d{4})(\d{2})(\d{2})T/);
if (!match) {
  console.error(`invalid snapshot timestamp: ${snapshot}`);
  process.exit(1);
}
const date = Date.UTC(Number(match[1]), Number(match[2]) - 1, Number(match[3]));
const age = (Date.now() - date) / 86400000;
if (age > maxDays) {
  console.error(`snapshot ${snapshot} is ${age.toFixed(1)} days old (limit ${maxDays})`);
  process.exit(1);
}
console.log(`snapshot age: ${age.toFixed(1)} days`);
EOF

if git -C "$repo" rev-parse --is-inside-work-tree >/dev/null 2>&1; then
    ca_epoch="$(git -C "$repo" log -1 --format=%ct -- src/docker/cacert.pem 2>/dev/null || true)"
    if [[ -n "$ca_epoch" ]]; then
        ca_days=$(( ( $(date +%s) - ca_epoch ) / 86400 ))
        if (( ca_days > max_ca_days )); then
            echo "warning: committed CA bundle is ${ca_days} days old (limit ${max_ca_days})" >&2
            [[ "${STRICT_SUPPLY_CHAIN:-0}" == "1" ]] && exit 1
        else
            echo "CA bundle age: ${ca_days} days"
        fi
    fi
fi

if [[ ! -f "$repo/docs/sbom/openssl-wasm-$package_version.cdx.json" ]]; then
    echo "warning: SBOM is missing for the current package version" >&2
    [[ "${STRICT_SUPPLY_CHAIN:-0}" == "1" ]] && exit 1
else
    echo "SBOM present"
fi

node - "$repo/package.json" <<'EOF'
const p = require(process.argv[2]);
if (!p.devDependencies || p.devDependencies.playwright !== "1.65.2") {
  console.error("Playwright is not pinned to 1.65.2");
  process.exit(1);
}
console.log("Playwright pin: 1.65.2");
EOF

if command -v npm >/dev/null 2>&1; then
    audit_log="$(mktemp "${TMPDIR:-/tmp}/openssl-wasm-audit.XXXXXX")"
    if ! npm audit --omit=dev --audit-level=high >"$audit_log" 2>&1; then
        echo "warning: npm audit reported a high-severity issue" >&2
        [[ "${STRICT_SUPPLY_CHAIN:-0}" == "1" ]] && exit 1
    else
        echo "npm audit: no high-severity runtime issues"
    fi
    rm -f "$audit_log"
fi

echo "Supply-chain freshness checks passed"
