#!/usr/bin/env bash
set -euo pipefail
out="${1:-cloud-inventory.json}"
command -v gcloud >/dev/null 2>&1 || { echo "error: gcloud CLI is required" >&2; exit 2; }
command -v jq >/dev/null 2>&1 || { echo "error: jq is required" >&2; exit 2; }
if ! gcloud auth list --filter=status:ACTIVE --format='value(account)' | grep -q .; then
    echo "error: no active gcloud account" >&2
    exit 1
fi
gcloud compute ssl-certificates list --format=json \
  | jq '[.[] | select(.certificate != null and .certificate != "") | {name: .name, pem: .certificate}] | {certificates: .}' >"$out"
count="$(jq '.certificates | length' "$out")"
if [[ "$count" == "0" ]]; then
    echo "warning: no exportable self-managed GCP certificates found (managed certificates do not expose PEM here)" >&2
fi
echo "GCP SSL certificate inventory written to $out"
