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

sha256_text() {
    if command -v shasum >/dev/null 2>&1; then
        printf '%s' "$1" | shasum -a 256 | awk '{ print $1 }'
    elif command -v sha256sum >/dev/null 2>&1; then
        printf '%s' "$1" | sha256sum | awk '{ print $1 }'
    elif command -v openssl >/dev/null 2>&1; then
        printf '%s' "$1" | openssl dgst -sha256 -r | awk '{ print $1 }'
    else
        echo "error: no SHA-256 tool found (shasum, sha256sum, or openssl)" >&2
        return 1
    fi
}

sha256_file() {
    if [[ ! -f "$1" || -L "$1" ]]; then
        echo "error: refusing to hash non-regular file: $1" >&2
        return 1
    fi
    if command -v shasum >/dev/null 2>&1; then
        shasum -a 256 "$1" | awk '{ print $1 }'
    elif command -v sha256sum >/dev/null 2>&1; then
        sha256sum "$1" | awk '{ print $1 }'
    elif command -v openssl >/dev/null 2>&1; then
        openssl dgst -sha256 -r "$1" | awk '{ print $1 }'
    else
        echo "error: no SHA-256 tool found (shasum, sha256sum, or openssl)" >&2
        return 1
    fi
}

format_epoch() {
    local epoch="$1"

    if date -u -r 0 +%Y >/dev/null 2>&1; then
        date -u -r "$epoch" +%Y-%m-%dT%H:%M:%SZ
    elif date -u -d "@0" +%Y >/dev/null 2>&1; then
        date -u -d "@$epoch" +%Y-%m-%dT%H:%M:%SZ
    else
        printf 'unknown'
    fi
}

image_label() {
    local image="$1"
    local label="$2"

    docker image inspect "$image" \
        --format "{{ index .Config.Labels \"$label\" }}" 2>/dev/null || true
}

# A slash in a ref is flattened. A short hash suffix prevents a collision
# between, for example, feature/foo and feature-foo.
output_name() {
    local ref="$1"
    local name
    local digest

    name="$(sanitize_name "$ref")"
    if [[ "$ref" != "$name" ]]; then
        digest="$(sha256_text "$ref")" || return 1
        name="$name-${digest:0:8}"
    fi

    printf '%s' "$name"
}

expected_version_for_ref() {
    local ref="$1"

    if [[ "$ref" =~ ^openssl-([0-9]+\.[0-9]+\.[0-9]+)$ ]]; then
        printf '%s' "${BASH_REMATCH[1]}"
    elif [[ "$ref" =~ ^OpenSSL_([0-9]+)_([0-9]+)_([0-9]+)-stable$ ]]; then
        printf '%s.%s.%s' "${BASH_REMATCH[1]}" "${BASH_REMATCH[2]}" "${BASH_REMATCH[3]}"
    elif [[ "$ref" =~ ^OpenSSL_([0-9]+)_([0-9]+)_([0-9]+)$ ]]; then
        printf '%s.%s.%s' "${BASH_REMATCH[1]}" "${BASH_REMATCH[2]}" "${BASH_REMATCH[3]}"
    elif [[ "$ref" =~ ^OpenSSL_([0-9]+)_([0-9]+)_([0-9]+)([a-z]+)$ ]]; then
        printf '%s.%s.%s%s' "${BASH_REMATCH[1]}" "${BASH_REMATCH[2]}" "${BASH_REMATCH[3]}" "${BASH_REMATCH[4]}"
    fi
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

process_start() {
    local pid="$1"
    ps -o lstart= -p "$pid" 2>/dev/null | sed 's/^ *//' || true
}

file_mtime() {
    stat -c %Y "$1" 2>/dev/null || stat -f %m "$1" 2>/dev/null || date +%s
}

lock_is_stale() {
    local lock_dir="$1"
    local pid_file="$lock_dir/pid"
    local start_file="$lock_dir/start"
    local created_file="$lock_dir/created"
    local pid
    local stored_start
    local current_start
    local age

    if [[ ! -f "$pid_file" ]]; then
        if [[ -f "$created_file" ]]; then
            age=$(( $(date +%s) - $(cat "$created_file" 2>/dev/null || echo 0) ))
        else
            age=$(( $(date +%s) - $(file_mtime "$lock_dir") ))
        fi
        (( age > ${LOCK_STALE_SECONDS:-86400} ))
        return
    fi

    pid="$(cat "$pid_file" 2>/dev/null || true)"
    if [[ -z "$pid" ]]; then
        if [[ -f "$created_file" ]]; then
            age=$(( $(date +%s) - $(cat "$created_file" 2>/dev/null || echo 0) ))
        else
            age=$(( $(date +%s) - $(file_mtime "$lock_dir") ))
        fi
        (( age > ${LOCK_STALE_SECONDS:-86400} ))
        return
    fi
    if ! kill -0 "$pid" 2>/dev/null; then
        return 0
    fi

    if [[ -f "$start_file" ]]; then
        stored_start="$(cat "$start_file" 2>/dev/null || true)"
        current_start="$(process_start "$pid")"
        if [[ -n "$stored_start" && -n "$current_start" && "$stored_start" != "$current_start" ]]; then
            return 0
        fi
    fi

    return 1
}

acquire_lock() {
    local lock_dir="$1"

    if ! mkdir "$lock_dir" 2>/dev/null; then
        if lock_is_stale "$lock_dir"; then
            echo "warning: removing stale lock $lock_dir" >&2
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
    printf '%s\n' "$(process_start "$$")" >"$lock_dir/start"
    printf '%s\n' "$(date +%s)" >"$lock_dir/created"
}

release_lock() {
    local lock_dir="$1"
    if [[ -n "$lock_dir" && -f "$lock_dir/pid" && "$(cat "$lock_dir/pid" 2>/dev/null || true)" == "$$" ]]; then
        rm -rf "$lock_dir"
    fi
}

cleanup_stale_locks() {
    local parent_dir="$1"
    local lock_dir

    for lock_dir in "$parent_dir"/.lock-*; do
        [[ -d "$lock_dir" ]] || continue
        if lock_is_stale "$lock_dir"; then
            echo "warning: removing stale lock $lock_dir" >&2
            rm -rf "$lock_dir"
        fi
    done
}

cleanup_stale_temp() {
    local parent_dir="$1"
    local minutes="${TEMP_MAX_AGE_MINUTES:-1440}"
    local entry
    local base
    local name
    local lock_dir

    [[ "$minutes" =~ ^[0-9]+$ ]] || minutes=1440
    if (( minutes < 60 )); then
        minutes=60
    fi

    while IFS= read -r entry; do
        base="$(basename "$entry")"
        case "$base" in
            .build-*|.stage-*)
                name="${base%.*}"
                name="${name#.build-}"
                name="${name#.stage-}"
                lock_dir="$parent_dir/.lock-$name"
                if [[ -d "$lock_dir" ]] && ! lock_is_stale "$lock_dir"; then
                    continue
                fi
                ;;
        esac
        rm -rf "$entry"
    done < <(find "$parent_dir" -maxdepth 1 -type d         \( -name '.build-*' -o -name '.stage-*' -o -name '.failed-logs-*' \)         -mmin +"$minutes" -print 2>/dev/null || true)
}

write_artifact_sbom() {
    local dir="$1"
    local ref="$2"
    local commit="${3:-}"
    local variant="${4:-wasm}"
    local js_sha="$5"
    local wasm_sha="${6:-}"
    local platform="${7:-linux-generic32}"
    local config="${8:-/usr/local/ssl/openssl.cnf}"
    local hashes

    if [[ -n "$wasm_sha" ]]; then
        hashes="{\"alg\": \"SHA-256\", \"content\": \"$js_sha\"}, {\"alg\": \"SHA-256\", \"content\": \"$wasm_sha\"}"
    else
        hashes="{\"alg\": \"SHA-256\", \"content\": \"$js_sha\"}"
    fi

    printf '{\n  "bomFormat": "CycloneDX",\n  "specVersion": "1.5",\n  "version": 1,\n  "metadata": {\n    "component": {\n      "type": "application",\n      "name": "openssl-wasm",\n      "version": "%s"\n    }\n  },\n  "components": [\n    {\n      "type": "library",\n      "name": "openssl",\n      "version": "%s",\n      "hashes": [%s],\n      "properties": [\n        { "name": "openssl:commit", "value": "%s" },\n        { "name": "openssl:variant", "value": "%s" },\n        { "name": "openssl:platform", "value": "%s" },\n        { "name": "openssl:config", "value": "%s" }\n      ]\n    }\n  ]\n}\n' \
        "$ref" "$ref" "$hashes" "$commit" "$variant" "$platform" "$config" >"$dir/sbom.json"
}

write_artifact_metadata() {
    local dir="$1"
    local ref="$2"
    local commit="${3:-}"
    local emsdk_version="${4:-${EMSDK_VERSION:-unknown}}"
    local emsdk_commit="${5:-${EMSDK_COMMIT:-unknown}}"
    local ubuntu_snapshot="${6:-${UBUNTU_SNAPSHOT:-unknown}}"
    local source_date_epoch="${7:-${SOURCE_DATE_EPOCH:-}}"
    local variant="${8:-wasm}"
    local platform="${9:-linux-generic32}"
    local config="${10:-/usr/local/ssl/openssl.cnf}"
    local js_sha
    local wasm_sha=""
    local built_at

    js_sha="$(sha256_file "$dir/openssl.js")" || return 1
    if [[ -f "$dir/openssl.wasm" ]]; then
        wasm_sha="$(sha256_file "$dir/openssl.wasm")" || return 1
    elif [[ "$variant" != "wasm2js" ]]; then
        echo "error: missing openssl.wasm for variant $variant" >&2
        return 1
    fi

    if [[ -n "$source_date_epoch" ]]; then
        built_at="$(format_epoch "$source_date_epoch")"
    else
        built_at="$(date -u +%Y-%m-%dT%H:%M:%SZ)"
    fi

    if [[ -n "$wasm_sha" ]]; then
        printf '%s  %s\n%s  %s\n' \
            "$js_sha" "openssl.js" \
            "$wasm_sha" "openssl.wasm" >"$dir/SHA256SUMS"
    else
        printf '%s  %s\n' "$js_sha" "openssl.js" >"$dir/SHA256SUMS"
    fi

    printf '{\n  "ref": "%s",\n  "commit": "%s",\n  "variant": "%s",\n  "platform": "%s",\n  "config": "%s",\n  "emsdkVersion": "%s",\n  "emsdkCommit": "%s",\n  "ubuntuSnapshot": "%s",\n  "sourceDateEpoch": "%s",\n  "builtAt": "%s",\n  "opensslJsSha256": "%s",\n  "opensslWasmSha256": "%s"\n}\n' \
        "$ref" "$commit" "$variant" "$platform" "$config" "$emsdk_version" "$emsdk_commit" "$ubuntu_snapshot" \
        "$source_date_epoch" "$built_at" "$js_sha" "$wasm_sha" >"$dir/build.json"

    write_artifact_sbom "$dir" "$ref" "$commit" "$variant" "$js_sha" "$wasm_sha" "$platform" "$config"
}

verify_artifact() {
    local dir="$1"
    local variant="${2:-wasm}"
    local hash
    local file
    local count=0
    local seen_js=0
    local seen_wasm=0
    local js_sha
    local wasm_sha=""

    if [[ -L "$dir/openssl.js" || -L "$dir/SHA256SUMS" || -L "$dir/build.json" || -L "$dir/openssl.wasm" ]]; then
        return 1
    fi
    if [[ ! -s "$dir/openssl.js" || ! -f "$dir/SHA256SUMS" || ! -f "$dir/build.json" ]]; then
        return 1
    fi
    if [[ "$variant" != "wasm2js" && ! -s "$dir/openssl.wasm" ]]; then
        return 1
    fi

    while read -r hash file; do
        [[ -n "$hash" && -n "$file" ]] || return 1
        case "$file" in
            openssl.js)
                [[ "$seen_js" == "0" ]] || return 1
                seen_js=1
                js_sha="$hash"
                ;;
            openssl.wasm)
                [[ "$seen_wasm" == "0" ]] || return 1
                seen_wasm=1
                wasm_sha="$hash"
                ;;
            *) return 1 ;;
        esac
        [[ "$(sha256_file "$dir/$file")" == "$hash" ]] || return 1
        count=$((count + 1))
    done <"$dir/SHA256SUMS"

    if [[ "$variant" == "wasm2js" ]]; then
        [[ "$count" == "1" && "$seen_js" == "1" && "$seen_wasm" == "0" ]] || return 1
    else
        [[ "$count" == "2" && "$seen_js" == "1" && "$seen_wasm" == "1" ]] || return 1
    fi

    grep -q "\"opensslJsSha256\": \"$js_sha\"" "$dir/build.json" || return 1
    if [[ "$variant" == "wasm2js" ]]; then
        grep -q '"opensslWasmSha256": ""' "$dir/build.json" || return 1
    else
        grep -q "\"opensslWasmSha256\": \"$wasm_sha\"" "$dir/build.json" || return 1
    fi

    return 0
}

resolve_remote_commit() {
    local ref="$1"
    local remotes

    remotes="$(git ls-remote https://github.com/openssl/openssl \
        "refs/tags/$ref" "refs/tags/$ref^{}" "refs/heads/$ref" 2>/dev/null || true)"
    printf '%s\n' "$remotes" | awk -v tag="refs/tags/$ref" -v peeled="refs/tags/$ref^{}" -v head="refs/heads/$ref" '
        $2 == tag { direct = $1 }
        $2 == peeled { tip = $1 }
        $2 == head { branch = $1 }
        END { print (tip != "" ? tip : (direct != "" ? direct : branch)) }
    '
}

artifact_ref() {
    local dir="$1"
    [[ -f "$dir/build.json" ]] || return 1
    sed -n 's/.*"ref": "\([^"]*\)".*/\1/p' "$dir/build.json" | head -n 1
}

recover_artifact() {
    local out_dir="$1"
    local parent_dir="$2"
    local name="$3"
    local variant="${4:-wasm}"
    local expected_ref="${5:-}"
    local backup
    local restored=0
    local candidate_ref

    if [[ ! -e "$out_dir" ]] || ! verify_artifact "$out_dir" "$variant"; then
        while IFS= read -r backup; do
            candidate_ref="$(artifact_ref "$backup" 2>/dev/null || true)"
            if [[ -n "$expected_ref" && "$candidate_ref" != "$expected_ref" ]]; then
                continue
            fi
            if verify_artifact "$backup" "$variant"; then
                echo "warning: restoring $out_dir from $backup" >&2
                rm -rf "$out_dir"
                mv "$backup" "$out_dir"
                restored=1
                break
            fi
        done < <(ls -1dt "$parent_dir"/.old-"$name"-* 2>/dev/null || true)
    fi

    find "$parent_dir" -maxdepth 1 -type d -name ".stage-$name.*" -exec rm -rf {} \; 2>/dev/null || true

    if [[ "$restored" == "1" ]] || verify_artifact "$out_dir" "$variant"; then
        while IFS= read -r backup; do
            candidate_ref="$(artifact_ref "$backup" 2>/dev/null || true)"
            if [[ -z "$expected_ref" || "$candidate_ref" == "$expected_ref" ]]; then
                rm -rf "$backup"
            fi
        done < <(ls -1d "$parent_dir"/.old-"$name"-* 2>/dev/null || true)
    else
        echo "warning: no valid artifact or backup found for $out_dir" >&2
        find "$parent_dir" -maxdepth 1 -type d -name ".old-$name-*" -print >&2 || true
    fi
}

verify_provenance() {
    local dir="$1"
    local image_id
    local sbom_path
    local sbom_sha
    local actual
    local build_ref
    local build_commit
    local build_variant
    local js_sha
    local wasm_sha
    local prov_ref
    local prov_commit
    local prov_variant
    local sbom_file

    if [[ ! -f "$dir/provenance.json" || ! -f "$dir/build.json" || ! -f "$dir/sbom.json" ]]; then
        return 1
    fi

    image_id="$(sed -n 's/.*"imageId": "\([^"]*\)".*/\1/p' "$dir/provenance.json" | head -n 1)"
    sbom_path="$(sed -n 's/.*"sbom": "\([^"]*\)".*/\1/p' "$dir/provenance.json" | head -n 1)"
    sbom_sha="$(sed -n 's/.*"sbomSha256": "\([^"]*\)".*/\1/p' "$dir/provenance.json" | head -n 1)"
    prov_ref="$(sed -n 's/.*"ref": "\([^"]*\)".*/\1/p' "$dir/provenance.json" | head -n 1)"
    prov_commit="$(sed -n 's/.*"commit": "\([^"]*\)".*/\1/p' "$dir/provenance.json" | head -n 1)"
    prov_variant="$(sed -n 's/.*"variant": "\([^"]*\)".*/\1/p' "$dir/provenance.json" | head -n 1)"

    build_ref="$(sed -n 's/.*"ref": "\([^"]*\)".*/\1/p' "$dir/build.json" | head -n 1)"
    build_commit="$(sed -n 's/.*"commit": "\([^"]*\)".*/\1/p' "$dir/build.json" | head -n 1)"
    build_variant="$(sed -n 's/.*"variant": "\([^"]*\)".*/\1/p' "$dir/build.json" | head -n 1)"
    js_sha="$(sed -n 's/.*"opensslJsSha256": "\([^"]*\)".*/\1/p' "$dir/build.json" | head -n 1)"
    wasm_sha="$(sed -n 's/.*"opensslWasmSha256": "\([^"]*\)".*/\1/p' "$dir/build.json" | head -n 1)"

    [[ "$image_id" =~ ^sha256:[0-9a-f]{64}$ ]] || return 1
    [[ -n "$build_ref" && -n "$build_commit" && "$build_commit" =~ ^[0-9a-f]{40,64}$ ]] || return 1
    [[ "$prov_ref" == "$build_ref" && "$prov_commit" == "$build_commit" && "$prov_variant" == "$build_variant" ]] || return 1
    [[ "$sbom_path" == "sbom.json" && "$sbom_sha" =~ ^[0-9a-f]{64}$ ]] || return 1

    sbom_file="$dir/$sbom_path"
    [[ -f "$sbom_file" ]] || return 1
    actual="$(sha256_file "$sbom_file")" || return 1
    [[ "$actual" == "$sbom_sha" ]] || return 1

    grep -q "\"$js_sha\"" "$sbom_file" || return 1
    if [[ -n "$wasm_sha" ]]; then
        grep -q "\"$wasm_sha\"" "$sbom_file" || return 1
    fi
    grep -q "\"$build_ref\"" "$sbom_file" || return 1
    grep -q "\"$build_commit\"" "$sbom_file" || return 1
}

promote_artifact() {
    local stage_dir="$1"
    local out_dir="$2"
    local parent_dir="$3"
    local name="$4"
    local variant="${5:-wasm}"
    local backup=""

    if [[ ! -d "$stage_dir" ]] || ! verify_artifact "$stage_dir" "$variant"; then
        echo "error: staged artifact is missing or invalid: $stage_dir" >&2
        return 1
    fi

    if [[ -e "$out_dir" ]]; then
        backup="$parent_dir/.old-$name-$$"
        if ! mv "$out_dir" "$backup"; then
            echo "error: unable to move current artifact aside: $out_dir" >&2
            return 1
        fi
    fi

    if ! mv "$stage_dir" "$out_dir"; then
        if [[ -n "$backup" && -e "$backup" ]]; then
            mv "$backup" "$out_dir" 2>/dev/null || true
        fi
        echo "error: unable to promote staged artifact: $out_dir" >&2
        return 1
    fi

    if ! verify_artifact "$out_dir" "$variant"; then
        echo "error: promoted artifact failed checksum verification: $out_dir" >&2
        rm -rf "$out_dir"
        if [[ -n "$backup" && -e "$backup" ]]; then
            mv "$backup" "$out_dir" 2>/dev/null || true
        fi
        return 1
    fi

    if [[ -n "$backup" ]]; then
        rm -rf "$backup"
    fi
}
