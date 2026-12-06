#!/usr/bin/env bash
set -euo pipefail
csr="${1:?usage: $0 request.csr}"
url="${EST_URL:?set EST_URL}"
out="${EST_OUT:-est-response.p7}"
case "$url" in https://*) ;; *) echo "error: EST_URL must use HTTPS" >&2; exit 1 ;; esac
host="$(printf '%s' "$url" | awk -F/ '{print $3}')"
netrc="$(mktemp "${TMPDIR:-/tmp}/openssl-wasm-est.XXXXXX")"
chmod 600 "$netrc"
trap 'rm -f "$netrc"' EXIT
printf 'machine %s login %s password %s\n' "$host" "${EST_USER:-}" "${EST_PASSWORD:-}" >"$netrc"
curl --fail --silent --show-error --proto '=https' --connect-timeout 10 --max-time 60 \
  --netrc-file "$netrc" \
  -H "Content-Type: application/pkcs10" \
  --data-binary "@$csr" "$url/.well-known/est/simpleenroll" -o "$out"
echo "EST response written to $out"
