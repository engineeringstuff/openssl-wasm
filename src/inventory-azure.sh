#!/usr/bin/env bash
set -euo pipefail
out="${1:-cloud-inventory.json}"
vault="${AZURE_KEYVAULT:?set AZURE_KEYVAULT}"
command -v az >/dev/null 2>&1 || { echo "error: az CLI is required" >&2; exit 2; }
command -v jq >/dev/null 2>&1 || { echo "error: jq is required" >&2; exit 2; }
tmp="$(mktemp "${TMPDIR:-/tmp}/openssl-wasm-azure.XXXXXX")"
trap 'rm -f "$tmp"' EXIT
: >"$tmp"
ids="$(az keyvault certificate list --vault-name "$vault" --query '[].id' -o tsv)" || { echo "error: Azure certificate list failed" >&2; exit 1; }
while IFS= read -r id; do
    [[ -n "$id" ]] || continue
    cer="$(az keyvault certificate show --id "$id" --query cer -o tsv 2>/dev/null || true)"
    [[ -n "$cer" && "$cer" != "None" ]] || continue
    pem="$(printf '%s' "$cer" | base64 --decode 2>/dev/null | openssl x509 -inform DER -outform PEM 2>/dev/null || true)"
    [[ -n "$pem" ]] || continue
    printf '%s\n' "$pem" | jq -Rs --arg name "$id" '{name: $name, pem: .}' >>"$tmp"
done <<<"$ids"
jq -s '{certificates: .}' "$tmp" >"$out"
echo "Azure Key Vault inventory written to $out"
