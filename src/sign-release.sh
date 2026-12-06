#!/usr/bin/env bash
set -euo pipefail

cd "$(dirname "$0")"
source ./lib.sh

ref="${1:-}"
if [[ -z "$ref" ]]; then
    package_main="$(node -e 'process.stdout.write(require(process.argv[1]).main)' "$(cd .. && pwd)/package.json")"
    ref="$(basename "$(dirname "$package_main")")"
fi
validate_ref "$ref"

key="${RELEASE_SIGNING_KEY:-}"
expected_fingerprint="${EXPECTED_SIGNING_FINGERPRINT:-B2F8DF290EC002EAF073BA0A32499492B4926B1A}"
name="$(output_name "$ref")"
dir="../bin/$name"

if [[ -z "$key" ]]; then
    echo "error: set RELEASE_SIGNING_KEY to a GPG key id" >&2
    exit 2
fi
if ! command -v gpg >/dev/null 2>&1; then
    echo "error: gpg is required for release signing" >&2
    exit 1
fi
if [[ ! -d "$dir" ]]; then
    echo "error: artifact directory not found: $dir" >&2
    exit 1
fi

fingerprint="$(gpg --batch --with-colons --fingerprint "$key" 2>/dev/null | awk -F: '$1 == "fpr" { print $10; exit }')"
if [[ -z "$fingerprint" ]]; then
    echo "error: signing key '$key' is not available in the local keyring" >&2
    exit 1
fi
if [[ "$fingerprint" != "$expected_fingerprint" ]]; then
    echo "error: signing key fingerprint $fingerprint is not the pinned release key $expected_fingerprint" >&2
    exit 1
fi

verify_artifact "$dir"
verify_provenance "$dir"
build_ref="$(sed -n 's/.*"ref": "\([^"]*\)".*/\1/p' "$dir/build.json" | head -n 1)"
if [[ "$build_ref" != "$ref" ]]; then
    echo "error: build.json ref $build_ref does not match requested ref $ref" >&2
    exit 1
fi
if [[ -z "${EXPECTED_SHA256SUMS:-}" && "${ALLOW_UNPINNED_SIGNING:-0}" != "1" ]]; then
    echo "error: set EXPECTED_SHA256SUMS to an out-of-band trusted checksum file before signing" >&2
    echo "       (or ALLOW_UNPINNED_SIGNING=1 only for local test signing)" >&2
    exit 1
fi
if [[ -n "${EXPECTED_SHA256SUMS:-}" ]]; then
    if [[ ! -f "$EXPECTED_SHA256SUMS" ]]; then
        echo "error: EXPECTED_SHA256SUMS file not found: $EXPECTED_SHA256SUMS" >&2
        exit 1
    fi
    if ! cmp -s "$EXPECTED_SHA256SUMS" "$dir/SHA256SUMS"; then
        echo "error: artifact SHA256SUMS does not match EXPECTED_SHA256SUMS" >&2
        exit 1
    fi
fi

gpg_args=(--batch --yes --armor --detach-sign --local-user "$key")
if [[ -n "${RELEASE_SIGNING_PASSPHRASE_FILE:-}" ]]; then
    if [[ ! -f "${RELEASE_SIGNING_PASSPHRASE_FILE}" ]]; then
        echo "error: signing passphrase file not found" >&2
        exit 1
    fi
    gpg_args+=(--pinentry-mode loopback --passphrase-file "${RELEASE_SIGNING_PASSPHRASE_FILE}")
fi

for file in SHA256SUMS build.json provenance.json sbom.json; do
    if [[ ! -f "$dir/$file" ]]; then
        echo "error: missing $dir/$file" >&2
        exit 1
    fi
    gpg "${gpg_args[@]}" --output "$dir/$file.asc" "$dir/$file"
    gpg --batch --verify "$dir/$file.asc" "$dir/$file" >/dev/null
    echo "Signed and verified $dir/$file"
done
