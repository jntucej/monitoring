//! Shared lazy Postgres pool.
//!
//! A single pool is built once in `app()` and cloned into every SQLx-backed
//! source (gates, presence, gate activity). `connect_lazy` validates the URL
//! and defers the TCP handshake until the first query, so the crate still
//! compiles and boots without a live database (tests/dev use in-memory
//! sources instead).

use sqlx::postgres::{PgPool, PgPoolOptions};

/// Build a lazy pool from `DATABASE_URL`. `None` when the URL is unusable, in
/// which case callers fall back to an in-memory source.
pub fn lazy_pool(database_url: &str) -> Option<PgPool> {
    PgPoolOptions::new()
        .max_connections(5)
        .connect_lazy(database_url)
        .ok()
}

#[cfg(test)]
mod tests {
    use super::*;

    #[tokio::test]
    async fn lazy_pool_accepts_postgres_url() {
        assert!(lazy_pool("postgres://u:p@127.0.0.1:5432/db").is_some());
    }

    #[test]
    fn lazy_pool_rejects_garbage() {
        assert!(lazy_pool("not-a-url").is_none());
    }
}
