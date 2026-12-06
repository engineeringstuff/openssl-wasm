#!/usr/bin/env bash
set -euo pipefail

csr="${1:-}"
if [[ -z "$csr" || ! -f "$csr" ]]; then
    echo "usage: $0 request.csr [output-dir]" >&2
    exit 2
fi
out="${2:-$(dirname "$csr")}"
mkdir -p "$out"

if ! openssl req -in "$csr" -noout -verify >/dev/null 2>&1; then
    echo "error: CSR signature or encoding is invalid" >&2
    exit 1
fi
if command -v sha256sum >/dev/null 2>&1; then
    hash="$(sha256sum "$csr" | awk '{ print $1 }')"
else
    hash="$(shasum -a 256 "$csr" | awk '{ print $1 }')"
fi
subject="$(openssl req -in "$csr" -noout -subject 2>/dev/null || true)"
{
    echo "# HSM CSR ceremony review"
    echo
    echo "CSR: $csr"
    echo "SHA-256: $hash"
    echo "Signature: valid"
    echo "Subject: ${subject#subject=}"
    echo
    echo "No private key was imported or used by this review."
    echo "Complete signing or issuance inside the external HSM ceremony."
    echo
    echo "## External ceremony"
    echo '```sh'
    printf 'openssl req -in %q -noout -verify\n' "$csr"
    echo '# Issue with the HSM vendor tool or a provider/engine configured on the HSM host.'
    echo '# Do not pass a PKCS#11 URI directly to openssl -CAkey without provider-specific options.'
    echo '```'
} >"$out/hsm-ceremony-review.md"
echo "Wrote $out/hsm-ceremony-review.md"
