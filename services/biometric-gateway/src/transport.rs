use std::io::{Read, Write};
use std::net::{TcpStream, ToSocketAddrs};
use std::sync::Arc;
use std::time::Duration;

use async_trait::async_trait;
use rustls::pki_types::ServerName;
use rustls::{ClientConfig, ClientConnection, RootCertStore, StreamOwned};
use serde_json::{json, Value};
use url::Url;

use crate::auth::{new_nonce, now_timestamp, signed_headers, DeviceCredentials};
use crate::model::{BiometricEvent, CommandAck, Heartbeat, PendingCommand};
use crate::queue::DeliveryOutcome;

#[derive(Debug, thiserror::Error)]
pub enum TransportError {
    #[error("invalid backend URL: {0}")]
    Url(String),
    #[error("HTTP transport error: {0}")]
    Io(String),
    #[error("TLS error: {0}")]
    Tls(String),
    #[error("backend returned HTTP {status}: {body}")]
    Http { status: u16, body: String },
    #[error("backend response could not be decoded: {0}")]
    Decode(String),
    #[error("backend authentication rejected the device: HTTP {0}")]
    Unauthorized(u16),
}

#[async_trait]
pub trait BackendTransport: Send + Sync {
    async fn send_event(&self, event: &BiometricEvent) -> Result<DeliveryOutcome, TransportError>;
    async fn send_heartbeat(&self, heartbeat: &Heartbeat) -> Result<(), TransportError>;
    async fn poll_commands(&self) -> Result<Vec<PendingCommand>, TransportError>;
    async fn ack_command(&self, ack: &CommandAck) -> Result<(), TransportError>;
}

/// Signed HTTPS/HTTP transport to the CEJOS biometric device API.
///
/// HTTPS is implemented with rustls using Mozilla's compiled-in roots; no
/// plaintext HTTP fallback is introduced automatically (the URL decides, so a
/// deployment must configure an https:// base URL).
#[derive(Debug, Clone)]
pub struct HttpTransport {
    base_url: Url,
    credentials: DeviceCredentials,
    timeout: Duration,
}

impl HttpTransport {
    pub fn new(base_url: &str, credentials: DeviceCredentials) -> Result<Self, TransportError> {
        let base_url = Url::parse(base_url).map_err(|e| TransportError::Url(e.to_string()))?;
        if base_url.scheme() != "https" && base_url.scheme() != "http" {
            return Err(TransportError::Url(
                "only http:// and https:// base URLs are supported".into(),
            ));
        }
        if base_url.host_str().is_none() {
            return Err(TransportError::Url("base URL has no host".into()));
        }
        Ok(Self {
            base_url,
            credentials,
            timeout: Duration::from_secs(15),
        })
    }

    pub fn with_timeout(mut self, timeout: Duration) -> Self {
        self.timeout = timeout;
        self
    }

    fn endpoint(&self, pathname: &str) -> Result<Url, TransportError> {
        let mut url = self.base_url.clone();
        url.set_path(pathname);
        url.set_query(None);
        Ok(url)
    }

    async fn request_json(
        &self,
        method: &str,
        pathname: &str,
        body: Option<&Value>,
    ) -> Result<(u16, Value), TransportError> {
        let body_text = body
            .map(|b| serde_json::to_string(b).map_err(|e| TransportError::Decode(e.to_string())))
            .transpose()?
            .unwrap_or_default();
        let url = self.endpoint(pathname)?;
        let creds = self.credentials.clone();
        let timeout = self.timeout;
        let path = pathname.to_string();
        let method = method.to_string();
        let body_text_for_request = body_text.clone();
        let has_body = body.is_some();

        tokio::task::spawn_blocking(move || {
            let headers = signed_headers(
                &creds,
                &method,
                &path,
                body_text_for_request.as_bytes(),
                now_timestamp(),
                &new_nonce(),
            );
            let (status, raw_body) = http_request(
                &url,
                &method,
                &body_text_for_request,
                &headers,
                timeout,
                has_body,
            )
            .map_err(|e| TransportError::Io(e.to_string()))?;
            let json = if raw_body.trim().is_empty() {
                json!({})
            } else {
                serde_json::from_str(&raw_body)
                    .map_err(|e| TransportError::Decode(format!("{e}: {raw_body}")))?
            };
            Ok((status, json))
        })
        .await
        .map_err(|e| TransportError::Io(format!("request task failed: {e}")))?
    }
}

#[async_trait]
impl BackendTransport for HttpTransport {
    async fn send_event(&self, event: &BiometricEvent) -> Result<DeliveryOutcome, TransportError> {
        let body =
            serde_json::to_value(event).map_err(|e| TransportError::Decode(e.to_string()))?;
        let (status, json) = self
            .request_json("POST", "/api/biometric/events", Some(&body))
            .await?;
        match status {
            200..=299 => {
                let duplicate = json
                    .get("data")
                    .and_then(|d| d.get("duplicate"))
                    .and_then(Value::as_bool)
                    .unwrap_or(false);
                Ok(if duplicate {
                    DeliveryOutcome::Duplicate
                } else {
                    DeliveryOutcome::Accepted
                })
            }
            401 | 403 => Err(TransportError::Unauthorized(status)),
            400 | 404 | 409 | 413 | 422 => {
                let code = json
                    .get("error")
                    .and_then(Value::as_str)
                    .unwrap_or("REJECTED");
                Ok(DeliveryOutcome::Rejected(code.to_string()))
            }
            _ => Err(TransportError::Http {
                status,
                body: json.to_string(),
            }),
        }
    }

    async fn send_heartbeat(&self, heartbeat: &Heartbeat) -> Result<(), TransportError> {
        let body =
            serde_json::to_value(heartbeat).map_err(|e| TransportError::Decode(e.to_string()))?;
        let (status, json) = self
            .request_json("POST", "/api/biometric/heartbeat", Some(&body))
            .await?;
        if (200..=299).contains(&status) {
            Ok(())
        } else if status == 401 || status == 403 {
            Err(TransportError::Unauthorized(status))
        } else {
            Err(TransportError::Http {
                status,
                body: json.to_string(),
            })
        }
    }

    async fn poll_commands(&self) -> Result<Vec<PendingCommand>, TransportError> {
        let (status, json) = self
            .request_json("GET", "/api/biometric/commands/pending", None)
            .await?;
        if !(200..=299).contains(&status) {
            if status == 401 || status == 403 {
                return Err(TransportError::Unauthorized(status));
            }
            return Err(TransportError::Http {
                status,
                body: json.to_string(),
            });
        }
        let commands = json
            .get("data")
            .and_then(|d| d.get("commands"))
            .cloned()
            .unwrap_or_else(|| json!([]));
        serde_json::from_value(commands)
            .map_err(|e| TransportError::Decode(format!("invalid commands: {e}")))
    }

    async fn ack_command(&self, ack: &CommandAck) -> Result<(), TransportError> {
        let body = serde_json::to_value(ack).map_err(|e| TransportError::Decode(e.to_string()))?;
        let (status, json) = self
            .request_json("POST", "/api/biometric/commands/ack", Some(&body))
            .await?;
        if (200..=299).contains(&status) {
            Ok(())
        } else if status == 401 || status == 403 {
            Err(TransportError::Unauthorized(status))
        } else {
            Err(TransportError::Http {
                status,
                body: json.to_string(),
            })
        }
    }
}

fn http_request(
    url: &Url,
    method: &str,
    body: &str,
    signed_headers: &[(String, String)],
    timeout: Duration,
    has_body: bool,
) -> Result<(u16, String), Box<dyn std::error::Error + Send + Sync>> {
    let host = url.host_str().ok_or("missing host")?;
    let port = url
        .port_or_known_default()
        .ok_or("missing port for URL scheme")?;
    let addr = (host, port)
        .to_socket_addrs()?
        .next()
        .ok_or("could not resolve host")?;
    let mut tcp = TcpStream::connect_timeout(&addr, timeout)?;
    tcp.set_read_timeout(Some(timeout))?;
    tcp.set_write_timeout(Some(timeout))?;

    let default_port = if url.scheme() == "https" { 443 } else { 80 };
    let host_header = if port == default_port {
        host.to_string()
    } else {
        format!("{host}:{port}")
    };
    let path = match url.query() {
        Some(q) => format!("{}?{}", url.path(), q),
        None => url.path().to_string(),
    };
    let mut request = format!("{method} {path} HTTP/1.1\r\nHost: {host_header}\r\n");
    request.push_str("Connection: close\r\n");
    request.push_str("Accept: application/json\r\n");
    if has_body {
        request.push_str("Content-Type: application/json\r\n");
    }
    request.push_str(&format!("Content-Length: {}\r\n", body.len()));
    for (name, value) in signed_headers {
        request.push_str(&format!("{name}: {value}\r\n"));
    }
    request.push_str("\r\n");
    request.push_str(body);

    let mut response_bytes = Vec::new();
    if url.scheme() == "https" {
        let mut roots = RootCertStore::empty();
        roots
            .roots
            .extend(webpki_roots::TLS_SERVER_ROOTS.iter().cloned());
        let provider = Arc::new(rustls::crypto::ring::default_provider());
        let config = ClientConfig::builder_with_provider(provider)
            .with_safe_default_protocol_versions()?
            .with_root_certificates(roots)
            .with_no_client_auth();
        let server_name = ServerName::try_from(host.to_string())?;
        let conn = ClientConnection::new(Arc::new(config), server_name)?;
        let mut tls = StreamOwned::new(conn, tcp);
        tls.write_all(request.as_bytes())?;
        tls.flush()?;
        tls.read_to_end(&mut response_bytes)?;
    } else {
        tcp.write_all(request.as_bytes())?;
        tcp.flush()?;
        tcp.read_to_end(&mut response_bytes)?;
    }

    parse_http_response(&response_bytes)
}

fn parse_http_response(
    bytes: &[u8],
) -> Result<(u16, String), Box<dyn std::error::Error + Send + Sync>> {
    let split = bytes
        .windows(4)
        .position(|w| w == b"\r\n\r\n")
        .ok_or("incomplete HTTP response")?;
    let head = std::str::from_utf8(&bytes[..split])?;
    let mut lines = head.split("\r\n");
    let status_line = lines.next().ok_or("missing status line")?;
    let status: u16 = status_line
        .split_whitespace()
        .nth(1)
        .ok_or("missing status code")?
        .parse()?;
    let mut chunked = false;
    for line in lines {
        if let Some((name, value)) = line.split_once(':') {
            if name.eq_ignore_ascii_case("transfer-encoding")
                && value.to_ascii_lowercase().contains("chunked")
            {
                chunked = true;
            }
        }
    }
    let raw_body = &bytes[split + 4..];
    let body = if chunked {
        decode_chunked(raw_body)?
    } else {
        raw_body.to_vec()
    };
    Ok((status, String::from_utf8_lossy(&body).into_owned()))
}

fn decode_chunked(mut data: &[u8]) -> Result<Vec<u8>, Box<dyn std::error::Error + Send + Sync>> {
    let mut out = Vec::new();
    loop {
        let line_end = data
            .windows(2)
            .position(|w| w == b"\r\n")
            .ok_or("invalid chunk header")?;
        let size_text = std::str::from_utf8(&data[..line_end])?
            .split(';')
            .next()
            .unwrap_or("")
            .trim();
        let size = usize::from_str_radix(size_text, 16)?;
        data = &data[line_end + 2..];
        if size == 0 {
            break;
        }
        if data.len() < size + 2 {
            return Err("truncated chunk body".into());
        }
        out.extend_from_slice(&data[..size]);
        data = &data[size + 2..];
    }
    Ok(out)
}

pub fn health_heartbeat(status: &str, queue_depth: usize) -> Heartbeat {
    Heartbeat {
        reported_at: chrono::Utc::now(),
        status: status.to_string(),
        latency_ms: None,
        uptime_seconds: None,
        queue_depth: Some(queue_depth as u64),
        firmware_version: Some(env!("CARGO_PKG_VERSION").to_string()),
        metrics: None,
        message: None,
    }
}
