# Debian with Node.js and npm, pinned for reproducible machine images.
FROM node:22.19.0-bookworm-slim@sha256:4a4884e8a44826194dff92ba316264f392056cbe243dcc9fd3551e71cea02b90

# Git/GitHub access, HTTP and JSON tools, fast search, and native build support.
RUN apt-get update \
    && apt-get install -y --no-install-recommends \
        bubblewrap \
        ca-certificates \
        curl \
        git \
        gh \
        jq \
        ripgrep \
        procps \
        build-essential \
        python3 \
    && rm -rf /var/lib/apt/lists/*

# Tailscale, pinned and checksum-verified, so sandboxes join the tailnet
# without downloading it at startup (the plugin's Tailscale settings).
RUN set -eu; \
    version=1.104.7; \
    arch=$(dpkg --print-architecture); \
    case "$arch" in \
        amd64) sum=e56693ff74a64f2591b7e819c280635a100aae1ddfb0ef058fcd052b7cd8d16c ;; \
        arm64) sum=d6bed2720310b328b861f943d7b4016c5358a9bad60575eb51e8143b79068484 ;; \
        *) echo "unsupported architecture $arch" >&2; exit 1 ;; \
    esac; \
    file="tailscale_${version}_${arch}.tgz"; \
    curl -fsSL --retry 3 -o "/tmp/$file" "https://pkgs.tailscale.com/stable/$file"; \
    echo "$sum  /tmp/$file" | sha256sum -c -; \
    tar -xzf "/tmp/$file" -C /tmp; \
    install -m 755 "/tmp/tailscale_${version}_${arch}/tailscale" "/tmp/tailscale_${version}_${arch}/tailscaled" /usr/local/bin/; \
    rm -rf /tmp/tailscale_*

# Package manager and coding agents. Versions match the supported BB providers.
RUN npm install -g \
        pnpm@9.15.0 \
        @earendil-works/pi-coding-agent@0.99.0 \
        @openai/codex@0.159.0 \
        @anthropic-ai/claude-code@2.1.284 \
    && npm cache clean --force

# Run agents as an unprivileged user with a writable home directory.
# BB installs its daemon on demand during bootstrap; it is not baked into this image.
USER node
WORKDIR /home/node
