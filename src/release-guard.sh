#!/usr/bin/env bash
set -euo pipefail

cd "$(dirname "$0")"
# A parent `npm publish --dry-run` exports this; internal pack/install must be real.
unset npm_config_dry_run
source ./lib.sh

package_json="$(cd .. && pwd)/package.json"
version="$(node -e 'process.stdout.write(require(process.argv[1]).version)' "$package_json")"
package_main="$(node -e 'process.stdout.write(require(process.argv[1]).main)' "$package_json")"
name="$(basename "$(dirname "$package_main")")"

if [[ -n "$(git status --porcelain)" ]]; then
    echo "error: working tree is not clean; commit before publishing" >&2
    exit 1
fi

tag_commit="$(git rev-parse -q --verify "refs/tags/v$version^{commit}" 2>/dev/null || true)"
head_commit="$(git rev-parse HEAD)"
if [[ -z "$tag_commit" || "$tag_commit" != "$head_commit" ]]; then
    echo "error: HEAD is not tagged exactly v$version; create the release tag first" >&2
    exit 1
fi
tag_type="$(git cat-file -t "refs/tags/v$version" 2>/dev/null || true)"
if [[ "$tag_type" != "tag" && "${ALLOW_LIGHTWEIGHT_RELEASE_TAG:-0}" != "1" ]]; then
    echo "error: v$version is not an annotated tag; create an annotated release tag" >&2
    exit 1
fi

if ! verify_artifact "../bin/$name"; then
    echo "error: artifact verification failed for $name" >&2
    exit 1
fi
if ! verify_provenance "../bin/$name"; then
    echo "error: provenance verification failed for $name" >&2
    exit 1
fi

build_ref="$(sed -n 's/.*"ref": "\([^"]*\)".*/\1/p' "../bin/$name/build.json" | head -n 1)"
if [[ "$build_ref" != "$name" ]]; then
    echo "error: build.json ref $build_ref does not match package artifact $name" >&2
    exit 1
fi
expected_commit="${EXPECTED_RELEASE_COMMIT:?set EXPECTED_RELEASE_COMMIT to the upstream commit being released}"
actual_commit="$(sed -n 's/.*"commit": "\([^"]*\)".*/\1/p' "../bin/$name/build.json" | head -n 1)"
if [[ "$actual_commit" != "$expected_commit" ]]; then
    echo "error: artifact commit $actual_commit does not match EXPECTED_RELEASE_COMMIT $expected_commit" >&2
    exit 1
fi
expected_image="${EXPECTED_RELEASE_IMAGE_ID:?set EXPECTED_RELEASE_IMAGE_ID to the pinned build image}"
actual_image="$(sed -n 's/.*"imageId": "\([^"]*\)".*/\1/p' "../bin/$name/provenance.json" | head -n 1)"
if [[ "$actual_image" != "$expected_image" ]]; then
    echo "error: artifact image $actual_image does not match EXPECTED_RELEASE_IMAGE_ID $expected_image" >&2
    exit 1
fi
expected_version="$(expected_version_for_ref "$name")"
if [[ -z "$expected_version" ]]; then
    echo "error: no expected OpenSSL version for $name" >&2
    exit 1
fi

repo_dir="$(cd .. && pwd)"
echo "==> release guard tests"
(cd "$repo_dir" && OPENSSL_EXPECTED_VERSION="$expected_version" npm test)
if [[ "${RELEASE_GUARD_SITE:-1}" != "0" ]]; then
    echo "==> release guard site tests"
    (cd "$repo_dir" && npm run test:site)
fi

echo "==> release guard ESM: $name"
OPENSSL_EXPECTED_VERSION="$expected_version" node "$(cd .. && pwd)/test/esm-run.mjs" "../bin/$name/openssl.js"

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
OPENSSL_EXPECTED_VERSION="$expected_version" npm run test:smoke

echo "Release guard passed for $version"
