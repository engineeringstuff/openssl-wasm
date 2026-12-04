#!/usr/bin/env bash
set -euo pipefail

cd "$(dirname "$0")/.."
current_ref="$(node -e 'process.stdout.write(require("./bin/openssl-3.5.10/build.json").ref)')"
current="${current_ref#openssl-}"
latest="$(curl -fsSL 'https://api.github.com/repos/openssl/openssl/releases?per_page=30' |
  node -e 'let s="";process.stdin.on("data",d=>s+=d).on("end",()=>{const tags=JSON.parse(s).map(r=>r.tag_name).filter(t=>/^openssl-3\.5\.[0-9]+$/.test(t)).map(t=>t.slice(8)).sort((a,b)=>{const av=a.split(".").map(Number),bv=b.split(".").map(Number);for(let i=0;i<3;i++){if(av[i]!==bv[i])return av[i]-bv[i]}return 0});process.stdout.write(tags.at(-1)||"")})')"
if [[ -z "$latest" ]]; then
  echo "error: could not determine latest OpenSSL 3.5 release" >&2
  exit 1
fi
echo "current: $current"
echo "latest:  $latest"
if [[ "$current" == "$latest" ]]; then
  echo "OpenSSL 3.5 is current"
else
  echo "An OpenSSL 3.5 update is available" >&2
  exit 1
fi
