#!/usr/bin/env bash
set -euo pipefail
csr="${1:?usage: $0 request.csr}"
url="${SCEP_URL:?set SCEP_URL}"
ca="${SCEP_CA:-ca.pem}"
key="${SCEP_KEY:-key.pem}"
out="${SCEP_OUT:-cert.pem}"
command -v sscep >/dev/null 2>&1 || { echo "error: sscep is required" >&2; exit 2; }
sscep enroll -c "$ca" -u "$url" -k "$key" -r "$csr" -e "$out"
echo "SCEP certificate written to $out"
