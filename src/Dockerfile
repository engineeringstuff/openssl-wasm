ARG UBUNTU_IMAGE=ubuntu:22.04@sha256:b000e69a50ff940390233025e7a337fb8469b509e2334fa4d018ac30f3e18cdb
FROM ${UBUNTU_IMAGE}

# Toolchain versions are pinned so old OpenSSL releases stay buildable.
ARG EMSDK_VERSION=3.1.74
ARG EMSDK_COMMIT=3d6d8ee910466516a53e665b86458faa81dae9ba
ARG OPENSSL_REPO=https://github.com/openssl/openssl.git

SHELL ["/bin/bash", "-c"]
ENV DEBIAN_FRONTEND=noninteractive

# Install dependencies
RUN apt-get update \
    && apt-get install -y --no-install-recommends \
        ca-certificates \
        curl \
        git \
        wget \
        build-essential \
        cmake \
        python3 \
        xutils-dev \
    && rm -rf /var/lib/apt/lists/*

# Clone and activate the pinned emsdk toolchain
RUN git clone https://github.com/emscripten-core/emsdk.git /emsdk \
    && cd /emsdk \
    && git checkout "${EMSDK_COMMIT}" \
    && ./emsdk install "${EMSDK_VERSION}" \
    && ./emsdk activate "${EMSDK_VERSION}"

# Clone OpenSSL. Blobs are fetched on demand so the image stays smaller while
# still making every tag and branch available for checkout.
RUN git clone --filter=blob:none "${OPENSSL_REPO}" /openssl

COPY ./docker/emscripten.sh /emscripten.sh
COPY ./docker/openssl.cnf /opt/openssl-wasm.cnf

RUN chmod +x /emscripten.sh

VOLUME [ "/WASM" ]

ENTRYPOINT [ "/emscripten.sh" ]
CMD [ "openssl-3.1" ]
