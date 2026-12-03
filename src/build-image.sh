#!/usr/bin/env bash
set -euo pipefail

cd "$(dirname "$0")"
source ./lib.sh
require_docker

image="${IMAGE_NAME:-openssl-wasm}"
build_args=(build --tag "$image")

# PULL=1 and NO_CACHE=1 are opt-in; normal builds reuse the pinned base and
# cached layers so repeated version builds are deterministic and fast.
if [[ "${PULL:-0}" == "1" ]]; then
    build_args+=(--pull)
fi
if [[ "${NO_CACHE:-0}" == "1" ]]; then
    build_args+=(--no-cache)
fi

# Keep the emsdk version and commit in sync. A version alone is resolved to
# its tag commit; a commit alone is refused because it has no version marker.
if [[ -n "${EMSDK_VERSION:-}" && "$EMSDK_VERSION" != "3.1.74" ]]; then
    for required in EMSDK_RELEASE_HASH EMSDK_BINARIES_SHA256_ARM64 EMSDK_BINARIES_SHA256_X64 EMSDK_NODE_SHA256_ARM64 EMSDK_NODE_SHA256_X64; do
        if [[ -z "${!required:-}" ]]; then
            echo "error: overriding EMSDK_VERSION requires $required" >&2
            exit 2
        fi
    done
fi

if [[ -n "${EMSDK_VERSION:-}" && -z "${EMSDK_COMMIT:-}" ]]; then
    EMSDK_COMMIT="$(git ls-remote https://github.com/emscripten-core/emsdk "refs/tags/${EMSDK_VERSION}" "refs/tags/${EMSDK_VERSION}^{}" | awk 'END { if (NF) print $1 }')"
    if [[ -z "$EMSDK_COMMIT" ]]; then
        echo "error: could not resolve emsdk version $EMSDK_VERSION" >&2
        exit 2
    fi
elif [[ -z "${EMSDK_VERSION:-}" && -n "${EMSDK_COMMIT:-}" ]]; then
    echo "error: EMSDK_COMMIT requires EMSDK_VERSION to be set" >&2
    exit 2
fi

if [[ -n "${EMSDK_VERSION:-}" ]]; then
    build_args+=(--build-arg "EMSDK_VERSION=$EMSDK_VERSION")
fi
if [[ -n "${EMSDK_COMMIT:-}" ]]; then
    build_args+=(--build-arg "EMSDK_COMMIT=$EMSDK_COMMIT")
fi
if [[ -n "${EMSDK_RELEASE_HASH:-}" ]]; then
    build_args+=(--build-arg "EMSDK_RELEASE_HASH=$EMSDK_RELEASE_HASH")
fi
if [[ -n "${EMSDK_BINARIES_SHA256_ARM64:-}" ]]; then
    build_args+=(--build-arg "EMSDK_BINARIES_SHA256_ARM64=$EMSDK_BINARIES_SHA256_ARM64")
fi
if [[ -n "${EMSDK_BINARIES_SHA256_X64:-}" ]]; then
    build_args+=(--build-arg "EMSDK_BINARIES_SHA256_X64=$EMSDK_BINARIES_SHA256_X64")
fi
if [[ -n "${EMSDK_NODE_SHA256_ARM64:-}" ]]; then
    build_args+=(--build-arg "EMSDK_NODE_SHA256_ARM64=$EMSDK_NODE_SHA256_ARM64")
fi
if [[ -n "${EMSDK_NODE_SHA256_X64:-}" ]]; then
    build_args+=(--build-arg "EMSDK_NODE_SHA256_X64=$EMSDK_NODE_SHA256_X64")
fi
if [[ -n "${UBUNTU_IMAGE:-}" ]]; then
    build_args+=(--build-arg "UBUNTU_IMAGE=$UBUNTU_IMAGE")
fi
if [[ -n "${OPENSSL_REPO:-}" ]]; then
    build_args+=(--build-arg "OPENSSL_REPO=$OPENSSL_REPO")
fi
if [[ -n "${UBUNTU_SNAPSHOT:-}" ]]; then
    build_args+=(--build-arg "UBUNTU_SNAPSHOT=$UBUNTU_SNAPSHOT")
fi
if [[ -n "${SOURCE_DATE_EPOCH:-}" ]]; then
    build_args+=(--build-arg "SOURCE_DATE_EPOCH=$SOURCE_DATE_EPOCH")
fi

docker "${build_args[@]}" .
