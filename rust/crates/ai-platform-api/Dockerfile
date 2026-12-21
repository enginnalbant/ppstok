FROM rust:1.85-slim-bookworm AS builder
WORKDIR /app
COPY Cargo.toml ./
COPY rust ./rust
RUN cargo build --release --bin ai-platform-api

FROM debian:bookworm-slim
RUN groupadd --system appuser && useradd --system --gid appuser appuser \
    && mkdir -p /data/ai-state && chown -R appuser:appuser /data/ai-state
COPY --from=builder /app/target/release/ai-platform-api /usr/local/bin/ai-platform-api
USER appuser
EXPOSE 8011
CMD ["ai-platform-api"]
