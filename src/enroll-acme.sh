#!/usr/bin/env bash
set -euo pipefail
csr="${1:?usage: $0 request.csr}"
server="${ACME_DIRECTORY:?set ACME_DIRECTORY}"
email="${ACME_EMAIL:?set ACME_EMAIL}"
out="${ACME_CERT_OUT:-cert.pem}"
chain="${ACME_CHAIN_OUT:-chain.pem}"
command -v certbot >/dev/null 2>&1 || { echo "error: certbot is required for this helper" >&2; exit 2; }
certbot certonly --non-interactive --agree-tos --email "$email" \
  --server "$server" --csr "$csr" --cert-path "$out" --chain-path "$chain"
echo "ACME certificate written to $out"
