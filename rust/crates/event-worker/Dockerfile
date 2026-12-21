FROM rust:1.85-slim-bookworm AS builder
WORKDIR /app
COPY Cargo.toml ./
COPY rust ./rust
RUN cargo build --release --bin event-worker

FROM debian:bookworm-slim
RUN groupadd --system appuser && useradd --system --gid appuser appuser
COPY --from=builder /app/target/release/event-worker /usr/local/bin/event-worker
USER appuser
EXPOSE 8030
CMD ["event-worker"]
