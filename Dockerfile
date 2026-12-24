# Build targets: runtime (internal API), frontend (nginx), standalone (default).

# 1. 前端
FROM node:24-slim AS web
ENV COREPACK_ENABLE_DOWNLOAD_PROMPT=0
WORKDIR /web
RUN corepack enable
COPY src/web/package.json src/web/pnpm-lock.yaml ./
RUN pnpm install --frozen-lockfile
COPY src/web/ ./
RUN pnpm build

# 2. 後端
FROM rust:1-trixie AS api
ARG CARGO_BUILD_JOBS=2
WORKDIR /workspace
COPY Cargo.toml Cargo.lock ./
COPY crates ./crates
COPY src/api ./src/api
# The registry and target directories are BuildKit cache mounts: a rebuild after
# a source change recompiles only this repository's own crates, and neither ends up
# in a layer. The target cache is named per project: other images also build in
# /workspace, and an unnamed cache would be shared with them. Cargo judges freshness
# by modification time, which COPY keeps, so `touch` stops it from reusing an
# artefact that was built from other sources.
RUN --mount=type=cache,target=/usr/local/cargo/registry \
    --mount=type=cache,id=feedback-inbox-target,target=/workspace/target \
    find crates src/api -type f -exec touch {} + && \
    cargo build -p feedback-inbox --release --locked \
    && cp target/release/feedback-inbox /usr/local/bin/feedback-inbox

# 3. Internal, nonroot API runtime
FROM debian:trixie-slim AS runtime
RUN useradd --uid 10001 --create-home --home-dir /home/app --shell /usr/sbin/nologin app \
    && mkdir -p /app/data \
    && chown app /app/data
WORKDIR /app
COPY --from=api /usr/local/bin/feedback-inbox /usr/local/bin/feedback-inbox
ENV FI_BIND=0.0.0.0:8787 \
    FI_DATA_DIR=/app/data \
    FI_STATIC_DIR=/app/web
VOLUME /app/data
EXPOSE 8787
USER app
CMD ["feedback-inbox"]

# 4. Compose public entry point: nginx serves the built SPA and proxies the API.
FROM nginx:stable-alpine AS frontend
COPY --from=web /web/dist /usr/share/nginx/html
COPY deploy/nginx.conf /etc/nginx/conf.d/default.conf
COPY deploy/nginx-proxy.conf /etc/nginx/snippets/proxy.conf
COPY deploy/nginx-static-headers.conf /etc/nginx/snippets/static-headers.conf

# 5. Preserve the standalone backend + static image for existing CI/direct runs.
FROM runtime AS standalone
COPY --from=web /web/dist /app/web
