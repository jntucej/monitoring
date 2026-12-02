//! Binary entry point. `cargo run -p gate-interfaces` boots the dev server.

use tokio::net::TcpListener;

#[tokio::main]
async fn main() {
    let _ = tracing_subscriber::fmt()
        .with_env_filter(
            tracing_subscriber::EnvFilter::try_from_default_env()
                .unwrap_or_else(|_| tracing_subscriber::EnvFilter::new("info")),
        )
        .try_init();
    let bind: String = std::env::var("GATE_BIND")
        .ok()
        .unwrap_or_else(|| "127.0.0.1:3011".into());
    let listener = TcpListener::bind(&bind).await.unwrap_or_else(|e| {
        eprintln!("bind {bind} failed: {e}");
        std::process::exit(1);
    });
    let config = gate_infrastructure::config::Config::from_env();
    let app = gate_interfaces::app(&config);
    match axum::serve(listener, app).await {
        Ok(_) => tracing::info!("rust core stopped"),
        Err(e) => {
            tracing::error!(error = %e, "rust core failed");
            std::process::exit(1);
        }
    }
}
