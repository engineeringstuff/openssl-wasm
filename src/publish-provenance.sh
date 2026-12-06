#!/usr/bin/env bash
set -euo pipefail

if [[ "${OPENSSL_WASM_PUBLISH_IN_PROGRESS:-0}" == "1" ]]; then
    echo "error: nested npm publish/provenance invocation detected" >&2
    exit 1
fi
ignore_scripts="$(printf '%s' "${npm_config_ignore_scripts:-false}" | tr '[:upper:]' '[:lower:]')"
case "$ignore_scripts" in
    true|1|yes|on) echo "error: npm_config_ignore_scripts would bypass the release guard" >&2; exit 1 ;;
esac
if [[ "$(npm config get ignore-scripts 2>/dev/null || true)" == "true" ]]; then
    echo "error: npm config ignore-scripts=true would bypass the release guard" >&2
    exit 1
fi
for arg in "$@"; do
    case "$arg" in
        --ignore-scripts|--ignore-scripts=*|-ignore-scripts|--no-provenance|--no-provenance=*|--provenance|--provenance=false|--provenance=false|--tag|--tag=*)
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
exec npm publish "$@" --provenance=true --ignore-scripts=false
