ARG UBUNTU_IMAGE=ubuntu:22.04@sha256:b000e69a50ff940390233025e7a337fb8469b509e2334fa4d018ac30f3e18cdb
FROM ${UBUNTU_IMAGE}

# Toolchain versions and the package snapshot are pinned to freeze package
# resolution. This does not guarantee that old OpenSSL releases still compile.
ARG EMSDK_VERSION=3.1.74
ARG EMSDK_COMMIT=3d6d8ee910466516a53e665b86458faa81dae9ba
ARG EMSDK_RELEASE_HASH=c2655005234810c7c42e02a18e4696554abe0352
ARG EMSDK_BINARIES_SHA256_ARM64=c7fcc532eb7ee1dc7df0eacb49128ded12e4d55a973b8a2a5215da8bb6c4027c
ARG EMSDK_BINARIES_SHA256_X64=a987bb4cded4f29437e8589accac204ce3c134feaaaf251bb97d0fdf450dce65
ARG EMSDK_NODE_SHA256_ARM64=a9ce85675ba33f00527f6234d90000946c0936fb4fca605f1891bb5f4fe6fb0a
ARG EMSDK_NODE_SHA256_X64=4543670b589593f8fa5f106111fd5139081da42bb165a9239f05195e405f240a
ARG OPENSSL_REPO=https://github.com/openssl/openssl.git
ARG UBUNTU_SNAPSHOT=20261201T000000Z
ARG SOURCE_DATE_EPOCH=1796083200

SHELL ["/bin/bash", "-c"]
ENV DEBIAN_FRONTEND=noninteractive
ENV SOURCE_DATE_EPOCH=${SOURCE_DATE_EPOCH}

LABEL org.openssl-wasm.emsdk.version="${EMSDK_VERSION}" \
      org.openssl-wasm.emsdk.commit="${EMSDK_COMMIT}" \
      org.openssl-wasm.ubuntu.snapshot="${UBUNTU_SNAPSHOT}" \
      org.openssl-wasm.source-date-epoch="${SOURCE_DATE_EPOCH}"

# Use a committed CA bundle to bootstrap the pinned snapshot without relying on
# the live base-image archive. The snapshot packages are still GPG-verified.
COPY ./docker/cacert.pem /opt/cacert.pem
RUN printf 'Acquire::https::CaInfo "/opt/cacert.pem";\nAcquire::CompressionTypes::Order { "xz"; };\nAcquire::Retries "10";\nAcquire::https::Timeout "60";\nAcquire::http::Timeout "60";\n' > /etc/apt/apt.conf.d/99snapshot-ca \
    && printf 'deb https://snapshot.ubuntu.com/ubuntu/%s/ jammy main restricted universe multiverse\ndeb https://snapshot.ubuntu.com/ubuntu/%s/ jammy-updates main restricted universe multiverse\ndeb https://snapshot.ubuntu.com/ubuntu/%s/ jammy-security main restricted universe multiverse\n' "${UBUNTU_SNAPSHOT}" "${UBUNTU_SNAPSHOT}" "${UBUNTU_SNAPSHOT}" > /etc/apt/sources.list \
    && rm -f /etc/apt/sources.list.d/* \
    && apt-get update \
    && apt-get install -y --no-install-recommends \
        ca-certificates \
        curl \
        git \
        wget \
        build-essential \
        cmake \
        python3 \
        xutils-dev \
    && rm -rf /var/lib/apt/lists/* /etc/apt/apt.conf.d/99snapshot-ca /opt/cacert.pem

# Clone and activate the pinned emsdk toolchain
RUN git clone https://github.com/emscripten-core/emsdk.git /emsdk \
    && cd /emsdk \
    && git checkout "${EMSDK_COMMIT}" \
    && arch="$(uname -m)" \
    && if [ "$arch" = "aarch64" ] || [ "$arch" = "arm64" ]; then \
         archive="wasm-binaries-arm64.tar.xz"; \
         expected="${EMSDK_BINARIES_SHA256_ARM64}"; \
         node_archive="node-v20.18.0-linux-arm64.tar.xz"; \
         node_expected="${EMSDK_NODE_SHA256_ARM64}"; \
       else \
         archive="wasm-binaries.tar.xz"; \
         expected="${EMSDK_BINARIES_SHA256_X64}"; \
         node_archive="node-v20.18.0-linux-x64.tar.xz"; \
         node_expected="${EMSDK_NODE_SHA256_X64}"; \
       fi \
    && mkdir -p /emsdk/downloads \
    && curl -fsSL "https://storage.googleapis.com/webassembly/emscripten-releases-builds/linux/${EMSDK_RELEASE_HASH}/${archive}" -o "/emsdk/downloads/${EMSDK_RELEASE_HASH}-${archive}" \
    && echo "${expected}  /emsdk/downloads/${EMSDK_RELEASE_HASH}-${archive}" | sha256sum -c - \
    && curl -fsSL "https://storage.googleapis.com/webassembly/emscripten-releases-builds/deps/${node_archive}" -o "/emsdk/downloads/${node_archive}" \
    && echo "${node_expected}  /emsdk/downloads/${node_archive}" | sha256sum -c - \
    && EMSDK_KEEP_DOWNLOADS=1 ./emsdk install "${EMSDK_VERSION}" \
    && ./emsdk activate "${EMSDK_VERSION}" \
    && rm -rf /emsdk/downloads

# Clone OpenSSL. Blobs are fetched on demand so the image stays smaller while
# still making every tag and branch available for checkout.
RUN git clone --filter=blob:none "${OPENSSL_REPO}" /openssl

COPY ./docker/emscripten.sh /emscripten.sh
COPY ./docker/openssl.cnf /opt/openssl-wasm.cnf

RUN chmod +x /emscripten.sh

VOLUME [ "/WASM" ]

ENTRYPOINT [ "/emscripten.sh" ]
CMD [ "openssl-3.1" ]
