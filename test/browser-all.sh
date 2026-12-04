#!/usr/bin/env bash
set -euo pipefail

cd "$(dirname "$0")"

for browser in chromium firefox webkit; do
    echo "==> $browser"
    BROWSER="$browser" node ./browser-run.js
    BROWSER="$browser" node ./browser-example.js
done
