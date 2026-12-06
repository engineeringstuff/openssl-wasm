#!/usr/bin/env bash
set -euo pipefail

if [[ "${OPENSSL_WASM_PUBLISH_IN_PROGRESS:-0}" == "1" ]]; then
    echo "error: nested npm publish/provenance invocation detected" >&2
    exit 1
fi
if [[ "${npm_config_ignore_scripts:-}" == "true" ]]; then
    echo "error: npm_config_ignore_scripts would bypass the release guard" >&2
    exit 1
fi
for arg in "$@"; do
    case "$arg" in
        --ignore-scripts|--no-provenance|--provenance=false|--tag|--tag=*)
            echo "error: refusing publish argument that bypasses release policy: $arg" >&2
            exit 1
            ;;
    esac
done
if [[ "${GITHUB_ACTIONS:-}" != "true" ]] || [[ -z "${ACTIONS_ID_TOKEN_REQUEST_URL:-}" ]]; then
    echo "error: npm provenance requires an OIDC-capable CI environment" >&2
    echo "       local/on-demand publishing cannot produce npm provenance" >&2
    exit 2
fi

# Do not use --ignore-scripts: prepublishOnly must run release-guard.sh.
export OPENSSL_WASM_PUBLISH_IN_PROGRESS=1
exec npm publish --provenance "$@"
