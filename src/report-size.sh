#!/usr/bin/env bash
set -euo pipefail

cd "$(dirname "$0")/.."
printf '%-32s %s\n' "Path" "Size"
printf '%-32s %s\n' "--------------------------------" "--------"
for path in bin/* site/dist dist/airgap; do
    [[ -e "$path" ]] || continue
    printf '%-32s %s\n' "$path" "$(du -sh "$path" | awk '{ print $1 }')"
done
if command -v npm >/dev/null 2>&1; then
    bytes="$(npm pack --dry-run --json --ignore-scripts 2>/dev/null | node -e 'let s="";process.stdin.on("data",d=>s+=d).on("end",()=>{try{console.log(JSON.parse(s)[0].size)}catch{console.log("unknown")}})')"
    printf '%-32s %s bytes\n' "npm package" "$bytes"
fi
