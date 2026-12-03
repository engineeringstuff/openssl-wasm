#!/usr/bin/env bash
set -euo pipefail

cd "$(dirname "$0")"
# A parent `npm publish --dry-run` exports this; internal pack/install must be real.
unset npm_config_dry_run
source ./lib.sh

package_json="$(cd .. && pwd)/package.json"
version="$(node -e 'process.stdout.write(require(process.argv[1]).version)' "$package_json")"
base_version="${version%%+*}"
base_version="${base_version%%-*}"
name="openssl-$base_version"

if [[ -n "$(git status --porcelain)" ]]; then
    echo "error: working tree is not clean; commit before publishing" >&2
    exit 1
fi

if ! git tag --points-at HEAD | grep -qx "v$version"; then
    echo "error: HEAD is not tagged v$version; create the release tag first" >&2
    exit 1
fi

verify_artifact "../bin/$name"
if ! verify_provenance "../bin/$name"; then
    echo "error: provenance verification failed for $name" >&2
    exit 1
fi

repo_dir="$(cd .. && pwd)"
echo "==> release guard tests"
(cd "$repo_dir" && npm test)

echo "==> release guard ESM: $name"
node "$(cd .. && pwd)/test/esm-run.mjs" "../bin/$name/openssl.js"

if [[ "${RELEASE_GUARD_REPRO:-0}" == "1" ]]; then
    echo "==> release guard reproducibility: $name"
    ./check-reproducibility.sh "$name"
else
    echo "==> reproducibility gate skipped (run 'npm run preflight' before release)"
fi

echo "==> release guard package install"
guard_tmp="$(mktemp -d)"
trap 'rm -rf "$guard_tmp"' EXIT
(cd "$repo_dir" && npm pack --pack-destination "$guard_tmp" >/dev/null)
mkdir -p "$guard_tmp/install"
cd "$guard_tmp/install"
npm init -y >/dev/null 2>&1
npm install "$guard_tmp/openssl-wasm-$version.tgz" >/dev/null 2>&1
cd node_modules/openssl-wasm
npm test

echo "Release guard passed for $version"
