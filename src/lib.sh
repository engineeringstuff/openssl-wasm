#!/usr/bin/env bash

# Shared helpers for the host-side build scripts.

validate_ref() {
    local ref="${1:-}"

    if [[ -z "$ref" ]]; then
        echo "error: a tag or branch name is required" >&2
        return 2
    fi

    if [[ "$ref" == -* ]]; then
        echo "error: ref must not start with '-': $ref" >&2
        return 2
    fi

    # Keep refs out of Docker mount/cidfile syntax and out of output paths.
    if [[ "$ref" == *[!A-Za-z0-9._/-]* ]]; then
        echo "error: ref contains unsupported characters: $ref" >&2
        return 2
    fi

    if ! git check-ref-format --branch "$ref" >/dev/null 2>&1; then
        echo "error: invalid git ref: $ref" >&2
        return 2
    fi
}

sanitize_name() {
    local name="${1//[^A-Za-z0-9_.-]/-}"
    name="${name#-}"
    [[ -n "$name" ]] || name="ref"
    printf '%s' "$name"
}

output_name() {
    sanitize_name "$1"
}

require_docker() {
    if ! command -v docker >/dev/null 2>&1; then
        echo "error: docker is required but was not found" >&2
        return 1
    fi

    if ! docker info >/dev/null 2>&1; then
        echo "error: the Docker daemon is not reachable" >&2
        return 1
    fi
}

acquire_lock() {
    local lock_dir="$1"

    if ! mkdir "$lock_dir" 2>/dev/null; then
        if [[ -f "$lock_dir/pid" ]] && ! kill -0 "$(cat "$lock_dir/pid")" 2>/dev/null; then
            rm -rf "$lock_dir"
            if ! mkdir "$lock_dir" 2>/dev/null; then
                echo "error: unable to acquire build lock: $lock_dir" >&2
                return 1
            fi
        else
            echo "error: another build is already running for this ref ($lock_dir)" >&2
            return 1
        fi
    fi

    printf '%s\n' "$$" >"$lock_dir/pid"
}

release_lock() {
    local lock_dir="$1"
    if [[ -n "$lock_dir" ]]; then
        rm -rf "$lock_dir"
    fi
}
