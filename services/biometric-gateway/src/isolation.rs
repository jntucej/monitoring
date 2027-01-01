use std::collections::BTreeMap;
use std::sync::mpsc::{self, Receiver, SyncSender};
use std::thread::{self, JoinHandle};

use chrono::{DateTime, Utc};

use crate::core::event_contract::RawObservation;

/// The only operations an isolated vendor SDK worker is allowed to perform.
/// There is deliberately no shell, URL, socket, file-path or arbitrary-script
/// variant: a vendor SDK cannot execute commands through the UBDA gateway.
#[derive(Debug, Clone, PartialEq, Eq)]
pub enum SdkOperation {
    /// Extract a canonical JSON event envelope from vendor SDK bytes.
    ExtractCanonicalEvent { max_payload_bytes: usize },
}

#[derive(Debug, Clone)]
pub struct SdkRequest {
    pub operation: SdkOperation,
    pub payload: Vec<u8>,
    pub attributes: BTreeMap<String, String>,
    pub received_at: DateTime<Utc>,
}

#[derive(Debug, thiserror::Error, Clone, PartialEq, Eq)]
pub enum SdkError {
    #[error("SDK payload exceeds limit of {0} bytes")]
    PayloadTooLarge(usize),
    #[error("SDK operation is not allowlisted")]
    OperationNotAllowed,
    #[error("isolated SDK worker is unavailable: {0}")]
    WorkerUnavailable(String),
    #[error("isolated SDK worker failed: {0}")]
    WorkerFailed(String),
}

/// Boundary for vendor SDK integrations. Real SDKs live behind this trait in
/// a separate, bounded worker; the core gateway only sees `RawObservation`.
pub trait IsolatedVendorSdk: Send + Sync {
    fn sdk_name(&self) -> &str;
    fn execute(&self, request: SdkRequest) -> Result<RawObservation, SdkError>;
}

type SdkJob = (SdkRequest, SyncSender<Result<RawObservation, SdkError>>);

/// Simulated isolated SDK host backed by a dedicated worker thread and a
/// bounded channel. The worker has no gateway state, no network access and no
/// process-spawn capability; its only operation is validating/copying bytes.
pub struct IsolatedSimulatedSdk {
    name: String,
    sender: Option<SyncSender<SdkJob>>,
    worker: Option<JoinHandle<()>>,
}

impl std::fmt::Debug for IsolatedSimulatedSdk {
    fn fmt(&self, f: &mut std::fmt::Formatter<'_>) -> std::fmt::Result {
        f.debug_struct("IsolatedSimulatedSdk")
            .field("name", &self.name)
            .finish()
    }
}

impl IsolatedSimulatedSdk {
    pub fn new(name: impl Into<String>) -> Self {
        let name = name.into();
        let (sender, receiver) = mpsc::sync_channel::<SdkJob>(8);
        let worker_name = name.clone();
        let worker = thread::Builder::new()
            .name(format!("vendor-sdk-{worker_name}"))
            .spawn(move || sdk_worker(receiver, &worker_name))
            .expect("spawn isolated SDK worker");
        Self {
            name,
            sender: Some(sender),
            worker: Some(worker),
        }
    }
}

fn sdk_worker(receiver: Receiver<SdkJob>, worker_name: &str) {
    while let Ok((request, reply)) = receiver.recv() {
        let response = match request.operation {
            SdkOperation::ExtractCanonicalEvent { max_payload_bytes } => {
                if request.payload.len() > max_payload_bytes {
                    Err(SdkError::PayloadTooLarge(max_payload_bytes))
                } else {
                    Ok(RawObservation {
                        payload: request.payload,
                        content_type: Some("application/json".into()),
                        topic: None,
                        source: Some(format!("vendor-sdk:{worker_name}")),
                        attributes: request.attributes,
                        received_at: request.received_at,
                    })
                }
            }
        };
        let _ = reply.send(response);
    }
}

impl IsolatedVendorSdk for IsolatedSimulatedSdk {
    fn sdk_name(&self) -> &str {
        &self.name
    }

    fn execute(&self, request: SdkRequest) -> Result<RawObservation, SdkError> {
        let sender = self
            .sender
            .as_ref()
            .ok_or_else(|| SdkError::WorkerUnavailable("worker is shut down".into()))?;
        let (reply_sender, reply_receiver) = mpsc::sync_channel(1);
        sender
            .send((request, reply_sender))
            .map_err(|e| SdkError::WorkerUnavailable(e.to_string()))?;
        reply_receiver
            .recv()
            .map_err(|e| SdkError::WorkerFailed(e.to_string()))?
    }
}

impl Drop for IsolatedSimulatedSdk {
    fn drop(&mut self) {
        // Close the request channel first so the worker exits, then join.
        self.sender.take();
        if let Some(worker) = self.worker.take() {
            let _ = worker.join();
        }
    }
}
