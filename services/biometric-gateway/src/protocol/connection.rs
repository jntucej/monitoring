use std::collections::{BTreeMap, VecDeque};

use crate::core::device_contract::ProtocolKind;
use crate::protocol::{InboundWireFrame, ProtocolError};

#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum ConnectionState {
    Connected,
    Disconnected,
    Failed,
}

/// Abstract protocol connection. Implementations own framing/connection
/// behavior behind an explicit device registration; no implementation may
/// scan a network or open unknown destinations.
pub trait ProtocolConnection: Send {
    fn protocol(&self) -> ProtocolKind;
    fn state(&self) -> ConnectionState;
    fn receive(&mut self) -> Result<Option<InboundWireFrame>, ProtocolError>;
}

/// Hardware-free, in-memory connection used to test interruption and recovery
/// without opening sockets. Frames queued while disconnected remain buffered
/// in order and are delivered after reconnect.
#[derive(Debug)]
pub struct SimulatedConnection {
    protocol: ProtocolKind,
    state: ConnectionState,
    queue: VecDeque<InboundWireFrame>,
    last_error: Option<String>,
}

impl SimulatedConnection {
    pub fn new(protocol: ProtocolKind) -> Self {
        Self {
            protocol,
            state: ConnectionState::Connected,
            queue: VecDeque::new(),
            last_error: None,
        }
    }

    pub fn push_frame(&mut self, frame: InboundWireFrame) {
        self.queue.push_back(frame);
    }

    pub fn disconnect(&mut self) {
        self.state = ConnectionState::Disconnected;
    }

    pub fn fail(&mut self, reason: impl Into<String>) {
        self.state = ConnectionState::Failed;
        self.last_error = Some(reason.into());
    }

    pub fn reconnect(&mut self) {
        self.state = ConnectionState::Connected;
        self.last_error = None;
    }

    pub fn queued_frames(&self) -> usize {
        self.queue.len()
    }

    pub fn last_error(&self) -> Option<&str> {
        self.last_error.as_deref()
    }
}

impl ProtocolConnection for SimulatedConnection {
    fn protocol(&self) -> ProtocolKind {
        self.protocol
    }

    fn state(&self) -> ConnectionState {
        self.state
    }

    fn receive(&mut self) -> Result<Option<InboundWireFrame>, ProtocolError> {
        match self.state {
            ConnectionState::Connected => Ok(self.queue.pop_front()),
            ConnectionState::Disconnected => Err(ProtocolError::Disconnected),
            ConnectionState::Failed => Err(ProtocolError::ConnectionFailed(
                self.last_error
                    .clone()
                    .unwrap_or_else(|| "connection failed".into()),
            )),
        }
    }
}

/// Explicit connection registry. Devices are added by operator action only;
/// there is no broadcast/scan discovery API.
#[derive(Default)]
pub struct ConnectionManager {
    connections: BTreeMap<String, Box<dyn ProtocolConnection>>,
}

impl std::fmt::Debug for ConnectionManager {
    fn fmt(&self, f: &mut std::fmt::Formatter<'_>) -> std::fmt::Result {
        let entries: Vec<_> = self
            .connections
            .iter()
            .map(|(device, conn)| (device.as_str(), conn.protocol(), conn.state()))
            .collect();
        f.debug_struct("ConnectionManager")
            .field("connections", &entries)
            .finish()
    }
}

impl ConnectionManager {
    pub fn new() -> Self {
        Self::default()
    }

    pub fn register_explicit(
        &mut self,
        device_code: impl Into<String>,
        connection: Box<dyn ProtocolConnection>,
    ) -> Result<(), ProtocolError> {
        let device_code = device_code.into();
        if self.connections.contains_key(&device_code) {
            return Err(ProtocolError::Malformed(format!(
                "connection already registered for device {device_code}"
            )));
        }
        self.connections.insert(device_code, connection);
        Ok(())
    }

    pub fn receive_for(
        &mut self,
        device_code: &str,
    ) -> Result<Option<InboundWireFrame>, ProtocolError> {
        let connection = self.connections.get_mut(device_code).ok_or_else(|| {
            ProtocolError::Unsupported(format!("no registered connection for {device_code}"))
        })?;
        connection.receive()
    }

    pub fn connection_state(&self, device_code: &str) -> Option<ConnectionState> {
        self.connections
            .get(device_code)
            .map(|connection| connection.state())
    }

    pub fn len(&self) -> usize {
        self.connections.len()
    }

    pub fn is_empty(&self) -> bool {
        self.connections.is_empty()
    }
}
