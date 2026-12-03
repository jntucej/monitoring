mod domain;
mod adapters;
mod registry;
mod api;

#[tokio::main]
async fn main() -> anyhow::Result<()> {
    tracing_subscriber::fmt::init();
    tracing::info!("Starting Presence Gateway Service...");

    let app = api::create_router();
    let listener = tokio::net::TcpListener::bind("0.0.0.0:8081").await?;
    tracing::info!("Presence Gateway listening on http://0.0.0.0:8081");

    axum::serve(listener, app).await?;
    Ok(())
}
