use std::sync::Arc;
use std::time::Duration;

use axum::extract::State;
use axum::routing::get;
use axum::{Json, Router};
use biometric_gateway::adapter::{BiometricAdapter, SimulatedTerminal};
use biometric_gateway::adapters::{
    simulated_acme_plugin, simulated_pollara_plugin, simulated_zyra_plugin,
    SimulatedAcmeFaceAdapter, SimulatedPollaraAdapter, SimulatedZyraFingerAdapter,
};
use biometric_gateway::auth::DeviceCredentials;
use biometric_gateway::core::event_contract::{NormalizationContext, RawObservation};
use biometric_gateway::core::AdapterPlugin;
use biometric_gateway::gateway::{Gateway, GatewayStatus, SimulatedControllerBridge};
use biometric_gateway::queue::DurableQueue;
use biometric_gateway::transport::HttpTransport;
use tokio::sync::RwLock;
use tracing::{error, info, warn};

type SharedStatus = Arc<RwLock<GatewayStatus>>;

async fn health_handler(State(state): State<SharedStatus>) -> Json<GatewayStatus> {
    Json(state.read().await.clone())
}

fn usage() -> &'static str {
    "biometric-gateway\n\nUSAGE:\n  biometric-gateway run        Run the signed event gateway loop\n  biometric-gateway simulate [--credential REF] [--result MATCH|NO_MATCH] [--confidence 0.95] [--direction IN|OUT]\n  biometric-gateway ubda-simulate --vendor sim-acme|sim-zyra [--result MATCH|NO_MATCH]\n\nENV (run):\n  BIOMETRIC_GATEWAY_BASE_URL   Base URL of the CEJOS backend (use https:// in production)\n  BIOMETRIC_DEVICE_CODE        Provisioned device code\n  BIOMETRIC_DEVICE_SECRET      Provisioned one-time device secret\n  BIOMETRIC_QUEUE_PATH         Durable queue file (default ./biometric-gateway-queue.json)\n  BIOMETRIC_GATEWAY_GATE_CODE  Simulated terminal gate code\n  BIOMETRIC_GATEWAY_LISTEN     Local health listener (default 127.0.0.1:8099)\n  BIOMETRIC_GATEWAY_INTERVAL_MS Loop interval (default 2000)\n  BIOMETRIC_GATEWAY_HEARTBEAT_EVERY Heartbeat interval seconds (default 30)\n"
}

fn arg_value(args: &[String], flag: &str) -> Option<String> {
    args.iter()
        .position(|a| a == flag)
        .and_then(|i| args.get(i + 1))
        .cloned()
}

async fn run_simulate(args: &[String]) -> Result<(), String> {
    let credential = arg_value(args, "--credential").unwrap_or_else(|| "SIM-CRED-0001".into());
    let result = arg_value(args, "--result").unwrap_or_else(|| "MATCH".into());
    let confidence: f64 = arg_value(args, "--confidence")
        .and_then(|v| v.parse().ok())
        .unwrap_or(0.96);
    let direction = arg_value(args, "--direction").unwrap_or_else(|| "IN".into());
    if result != "MATCH" && result != "NO_MATCH" && result != "ERROR" {
        return Err("--result must be MATCH, NO_MATCH or ERROR".into());
    }
    if direction != "IN" && direction != "OUT" && direction != "UNKNOWN" {
        return Err("--direction must be IN, OUT or UNKNOWN".into());
    }
    let device_code =
        std::env::var("BIOMETRIC_DEVICE_CODE").unwrap_or_else(|_| "SIM-DEVICE-1".into());
    let gate_code =
        std::env::var("BIOMETRIC_GATEWAY_GATE_CODE").unwrap_or_else(|_| "SIM-GATE-1".into());
    let mut terminal = SimulatedTerminal::new(device_code, gate_code);
    let event = terminal.queue_verification(&credential, &result, confidence, &direction);
    let polled = terminal.poll(chrono::Utc::now());
    if polled.len() != 1 {
        return Err("simulator did not produce an event".into());
    }
    println!(
        "{}",
        serde_json::to_string_pretty(&event).map_err(|e| e.to_string())?
    );
    eprintln!("note: simulated terminal output — no hardware compatibility claim is made");
    Ok(())
}

async fn run_ubda_simulate(args: &[String]) -> Result<(), String> {
    let vendor = arg_value(args, "--vendor").unwrap_or_else(|| "sim-acme".into());
    let result = arg_value(args, "--result").unwrap_or_else(|| "MATCH".into());
    let matched = match result.as_str() {
        "MATCH" => true,
        "NO_MATCH" => false,
        other => return Err(format!("--result must be MATCH or NO_MATCH, got {other}")),
    };
    let device_code =
        std::env::var("BIOMETRIC_DEVICE_CODE").unwrap_or_else(|_| "SIM-DEVICE-1".into());
    let gate_code =
        std::env::var("BIOMETRIC_GATEWAY_GATE_CODE").unwrap_or_else(|_| "SIM-GATE-1".into());
    let (plugin, payload, adapter_id): (Arc<dyn AdapterPlugin>, serde_json::Value, &str) =
        match vendor.as_str() {
            "sim-acme" => {
                let plugin = simulated_acme_plugin();
                let payload =
                    SimulatedAcmeFaceAdapter::sample_payload("acme-evt-0001", "EMP-1001", matched);
                (plugin, payload, "sim.acme-face.rest")
            }
            "sim-zyra" => {
                let plugin = simulated_zyra_plugin();
                let payload =
                    SimulatedZyraFingerAdapter::sample_payload("zyra-msg-0001", "FP-2002", matched);
                (plugin, payload, "sim.zyra-fp.mqtt")
            }
            "sim-pollara" => {
                let plugin = simulated_pollara_plugin();
                let payload =
                    SimulatedPollaraAdapter::sample_payload("pollara-evt-0001", "MF-3003", matched);
                (plugin, payload, "sim.pollara-card.tcp")
            }
            other => {
                return Err(format!(
                    "--vendor must be sim-acme, sim-zyra or sim-pollara, got {other}"
                ))
            }
        };
    let context = NormalizationContext {
        device_code,
        gate_code,
        adapter_id: adapter_id.into(),
        max_payload_bytes: 64 * 1024,
    };
    let raw = RawObservation::from_json(&payload);
    let events = plugin
        .normalize(&context, &raw)
        .map_err(|e| format!("normalization failed: {e}"))?;
    println!(
        "{}",
        serde_json::to_string_pretty(&events).map_err(|e| e.to_string())?
    );
    eprintln!("note: simulated vendor payload — no hardware compatibility claim is made");
    Ok(())
}

async fn run_gateway() -> Result<(), String> {
    let base_url = std::env::var("BIOMETRIC_GATEWAY_BASE_URL")
        .map_err(|_| "BIOMETRIC_GATEWAY_BASE_URL is required".to_string())?;
    let device_code = std::env::var("BIOMETRIC_DEVICE_CODE")
        .map_err(|_| "BIOMETRIC_DEVICE_CODE is required".to_string())?;
    let device_secret = std::env::var("BIOMETRIC_DEVICE_SECRET")
        .map_err(|_| "BIOMETRIC_DEVICE_SECRET is required".to_string())?;
    if device_secret.trim().is_empty() {
        return Err("BIOMETRIC_DEVICE_SECRET must not be empty".into());
    }
    let gate_code =
        std::env::var("BIOMETRIC_GATEWAY_GATE_CODE").unwrap_or_else(|_| "SIM-GATE-1".into());
    let queue_path = std::env::var("BIOMETRIC_QUEUE_PATH")
        .unwrap_or_else(|_| "./biometric-gateway-queue.json".into());
    let listen =
        std::env::var("BIOMETRIC_GATEWAY_LISTEN").unwrap_or_else(|_| "127.0.0.1:8099".into());
    let interval_ms: u64 = std::env::var("BIOMETRIC_GATEWAY_INTERVAL_MS")
        .ok()
        .and_then(|v| v.parse().ok())
        .unwrap_or(2_000);
    let heartbeat_every: u64 = std::env::var("BIOMETRIC_GATEWAY_HEARTBEAT_EVERY")
        .ok()
        .and_then(|v| v.parse().ok())
        .unwrap_or(30);

    let transport = HttpTransport::new(
        &base_url,
        DeviceCredentials {
            device_code: device_code.clone(),
            device_secret,
        },
    )
    .map_err(|e| e.to_string())?;
    let queue = DurableQueue::open(&queue_path).map_err(|e| e.to_string())?;
    let adapter = Box::new(SimulatedTerminal::new(device_code.clone(), gate_code));
    let mut gateway = Gateway::new(
        device_code,
        adapter,
        queue,
        Arc::new(transport),
        Arc::new(SimulatedControllerBridge),
    );

    let initial = gateway.status();
    let shared: SharedStatus = Arc::new(RwLock::new(initial));
    let listener = tokio::net::TcpListener::bind(&listen)
        .await
        .map_err(|e| format!("failed to bind local health listener {listen}: {e}"))?;
    let app = Router::new()
        .route("/health", get(health_handler))
        .route("/status", get(health_handler))
        .with_state(Arc::clone(&shared));
    tokio::spawn(async move {
        if let Err(err) = axum::serve(listener, app).await {
            error!(%err, "local health listener failed");
        }
    });

    info!(listen = %listen, queue = %queue_path, "biometric gateway starting");
    let mut last_heartbeat = std::time::Instant::now() - Duration::from_secs(heartbeat_every);
    let mut ticker = tokio::time::interval(Duration::from_millis(interval_ms.max(100)));
    loop {
        ticker.tick().await;

        if let Err(err) = gateway.collect_adapter_events() {
            warn!(%err, "adapter collection failed");
        }
        if let Err(err) = gateway.flush_queue(50).await {
            warn!(%err, "event delivery failed; queue retained for retry");
        }
        if let Err(err) = gateway.process_commands().await {
            warn!(%err, "command polling failed");
        }
        if last_heartbeat.elapsed() >= Duration::from_secs(heartbeat_every) {
            last_heartbeat = std::time::Instant::now();
            if let Err(err) = gateway.send_heartbeat().await {
                warn!(%err, "heartbeat delivery failed");
            }
        }

        let next = gateway.status();
        *shared.write().await = next;
    }
}

#[tokio::main]
async fn main() {
    tracing_subscriber::fmt()
        .with_env_filter(
            tracing_subscriber::EnvFilter::try_from_default_env()
                .unwrap_or_else(|_| tracing_subscriber::EnvFilter::new("info")),
        )
        .init();

    let args: Vec<String> = std::env::args().skip(1).collect();
    let result = match args.first().map(String::as_str) {
        Some("run") => run_gateway().await,
        Some("simulate") => run_simulate(&args[1..]).await,
        Some("ubda-simulate") => run_ubda_simulate(&args[1..]).await,
        Some("--help") | Some("-h") | Some("help") | None => {
            println!("{}", usage());
            Ok(())
        }
        Some(other) => Err(format!("unknown command: {other}\n\n{}", usage())),
    };
    if let Err(err) = result {
        eprintln!("error: {err}");
        std::process::exit(1);
    }
    // `run` is an infinite loop; other commands exit immediately.
    if args.first().map(String::as_str) == Some("run") {
        std::future::pending::<()>().await;
    }
}
