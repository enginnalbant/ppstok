FROM rust:1.85-slim-bookworm AS builder
WORKDIR /app
COPY Cargo.toml ./
COPY rust ./rust
RUN cargo build --release --bin graph-service

FROM debian:bookworm-slim
RUN groupadd --system appuser && useradd --system --gid appuser appuser \
    && mkdir -p /data/ladybug && chown -R appuser:appuser /data/ladybug
COPY --from=builder /app/target/release/graph-service /usr/local/bin/graph-service
USER appuser
EXPOSE 8020
CMD ["graph-service"]
