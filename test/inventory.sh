#!/usr/bin/env bash
set -euo pipefail

root="$(cd "$(dirname "$0")/.." && pwd)"
tmp="$(mktemp -d "${TMPDIR:-/tmp}/openssl-wasm-inventory-test.XXXXXX")"
trap 'rm -rf "$tmp"' EXIT
mkdir -p "$tmp/bin"
cat >"$tmp/bin/aws" <<'SCRIPT'
#!/usr/bin/env bash
set -euo pipefail
if [[ "$1 $2" == "sts get-caller-identity" ]]; then
    echo '{"Account":"123"}'
    exit 0
fi
if [[ "$1 $2" == "acm list-certificates" ]]; then
    if [[ "${AWS_FAIL:-0}" == "1" ]]; then echo "denied" >&2; exit 1; fi
    if [[ "$*" == *--next-token* ]]; then
        echo '{"CertificateSummaryList":[{"CertificateArn":"arn:two"}]}'
    else
        echo '{"CertificateSummaryList":[{"CertificateArn":"arn:one"}],"NextToken":"next"}'
    fi
    exit 0
fi
if [[ "$1 $2" == "acm get-certificate" ]]; then
    echo "-----BEGIN CERTIFICATE-----
fixture
-----END CERTIFICATE-----"
    exit 0
fi
echo "unexpected aws invocation: $*" >&2
exit 1
SCRIPT
chmod +x "$tmp/bin/aws"
PATH="$tmp/bin:$PATH" "$root/src/inventory-aws.sh" "$tmp/aws.json" >/dev/null
[[ "$(jq '.certificates | length' "$tmp/aws.json")" == "2" ]]
echo "PASS AWS inventory pagination"
if PATH="$tmp/bin:$PATH" AWS_FAIL=1 "$root/src/inventory-aws.sh" "$tmp/fail.json" >/dev/null 2>&1; then
    echo "FAIL AWS failure was silently accepted" >&2
    exit 1
else
    echo "PASS AWS failure is rejected"
fi

cat >"$tmp/bin/az" <<'SCRIPT'
#!/usr/bin/env bash
set -euo pipefail
if [[ "$1 $2" == "keyvault certificate" && "$3" == "list" ]]; then
    echo "https://vault.example/certificates/one"
    exit 0
fi
if [[ "$1 $2" == "keyvault certificate" && "$3" == "show" ]]; then
    echo "-----BEGIN CERTIFICATE-----"
    echo "fixture"
    echo "-----END CERTIFICATE-----"
    exit 0
fi
exit 1
SCRIPT
chmod +x "$tmp/bin/az"
# Azure script expects a base64 DER cer; use a real CA PEM converted to base64 DER for the fixture.
openssl x509 -in "$root/test/fixtures/ocsp/ca.pem" -outform DER 2>/dev/null | base64 >"$tmp/cer.txt" || true
# The fake above returns PEM, which the script rejects; replace it with base64 DER for the success case.
cat >"$tmp/bin/az" <<SCRIPT
#!/usr/bin/env bash
set -euo pipefail
if [[ "\$1 \$2" == "keyvault certificate" && "\$3" == "list" ]]; then echo "https://vault.example/certificates/one"; exit 0; fi
if [[ "\$1 \$2" == "keyvault certificate" && "\$3" == "show" ]]; then cat "$tmp/cer.txt"; exit 0; fi
exit 1
SCRIPT
chmod +x "$tmp/bin/az"
PATH="$tmp/bin:$PATH" AZURE_KEYVAULT=test "$root/src/inventory-azure.sh" "$tmp/azure.json" >/dev/null
[[ "$(jq '.certificates | length' "$tmp/azure.json")" == "1" ]]
echo "PASS Azure inventory ingestion"

cat >"$tmp/bin/gcloud" <<'SCRIPT'
#!/usr/bin/env bash
set -euo pipefail
if [[ "$1 $2" == "auth list" ]]; then echo "test@example.invalid"; exit 0; fi
if [[ "$1 $2" == "compute ssl-certificates" ]]; then
  printf '[{"name":"gcp-cert","certificate":"-----BEGIN CERTIFICATE-----\\nfixture\\n-----END CERTIFICATE-----\\n"}]'
  exit 0
fi
exit 1
SCRIPT
chmod +x "$tmp/bin/gcloud"
PATH="$tmp/bin:$PATH" "$root/src/inventory-gcp.sh" "$tmp/gcp.json" >/dev/null
[[ "$(jq '.certificates | length' "$tmp/gcp.json")" == "1" ]]
echo "PASS GCP inventory ingestion"
