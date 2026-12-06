#!/usr/bin/env bash
set -euo pipefail
out="${1:-cloud-inventory.json}"
command -v aws >/dev/null 2>&1 || { echo "error: aws CLI is required" >&2; exit 2; }
command -v jq >/dev/null 2>&1 || { echo "error: jq is required" >&2; exit 2; }
if ! aws sts get-caller-identity >/dev/null 2>&1; then
    echo "error: AWS credentials are not configured" >&2
    exit 1
fi
tmp="$(mktemp "${TMPDIR:-/tmp}/openssl-wasm-aws.XXXXXX")"
trap 'rm -f "$tmp"' EXIT
: >"$tmp"
next_token=""
while :; do
    if [[ -n "$next_token" ]]; then
        page="$(aws acm list-certificates --next-token "$next_token" --output json)" || { echo "error: AWS ACM list failed" >&2; exit 1; }
    else
        page="$(aws acm list-certificates --output json)" || { echo "error: AWS ACM list failed" >&2; exit 1; }
    fi
    while IFS= read -r arn; do
        [[ -n "$arn" ]] || continue
        pem="$(aws acm get-certificate --certificate-arn "$arn" --query 'Certificate' --output text)" || { echo "error: AWS ACM read failed for $arn" >&2; exit 1; }
        chain="$(aws acm get-certificate --certificate-arn "$arn" --query 'CertificateChain' --output text 2>/dev/null || true)"
        printf '%s\n%s\n' "$pem" "$chain" | jq -Rs --arg name "$arn" '{name: $name, pem: .}' >>"$tmp"
    done < <(printf '%s' "$page" | jq -r '.CertificateSummaryList[].CertificateArn')
    next_token="$(printf '%s' "$page" | jq -r '.NextToken // empty')"
    [[ -n "$next_token" ]] || break
done
jq -s '{certificates: .}' "$tmp" >"$out"
echo "AWS ACM inventory written to $out"
