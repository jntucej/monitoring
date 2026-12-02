//! `gate-events` — the real-time event bus.
//!
//! Faithful mirror of `src/lib/sse-ring-buffer.ts` + `sse-registry.ts`:
//! - a monotonic-id ring buffer per topic (replay on reconnect via
//!   `Last-Event-ID`)
//! - a live broadcast channel so subscribers receive new events in real time
//! - the exact SSE wire format: `id: N\n[event: name\ndata: JSON]\n\n`
//!
//! This crate is transport-agnostic (tokio, no axum): interfaces layers the
//! SSE/WS endpoint on top. No DB access.

use std::collections::VecDeque;
use std::sync::atomic::{AtomicU64, Ordering};
use std::sync::Mutex;

use serde::{Deserialize, Serialize};

/// A buffered event.
#[derive(Debug, Clone, Serialize, Deserialize, PartialEq, Eq)]
pub struct BufferedEvent {
    pub id: u64,
    pub event: Option<String>,
    pub data: serde_json::Value,
    pub at: i64,
}

/// A monotonic-id ring buffer for one SSE topic. Capacity caps memory; the
/// highest id is retained so reconnects can check the gap.
pub struct RingBuffer {
    cap: usize,
    events: Mutex<VecDeque<BufferedEvent>>,
    next_id: AtomicU64,
    highest: AtomicU64,
}

impl RingBuffer {
    pub fn new(cap: usize) -> Self {
        Self {
            cap: cap.max(1),
            events: Mutex::new(VecDeque::with_capacity(cap.max(1))),
            next_id: AtomicU64::new(1),
            highest: AtomicU64::new(0),
        }
    }

    /// Record an event. Bumps the monotonic id; trims to capacity.
    pub fn record(&self, event: Option<String>, data: serde_json::Value, at: i64) -> u64 {
        let id = self.next_id.fetch_add(1, Ordering::SeqCst);
        self.highest.store(id, Ordering::SeqCst);
        let e = BufferedEvent {
            id,
            event,
            data,
            at,
        };
        let mut q = self.events.lock().unwrap();
        q.push_back(e);
        if q.len() > self.cap {
            q.pop_front();
        }
        id
    }

    /// Replay events with id > threshold (Last-Event-ID semantics).
    pub fn replay_since(&self, threshold: u64) -> Vec<BufferedEvent> {
        self.events
            .lock()
            .unwrap()
            .iter()
            .filter(|e| e.id > threshold)
            .cloned()
            .collect()
    }

    pub fn highest(&self) -> u64 {
        self.highest.load(Ordering::SeqCst)
    }

    pub fn len(&self) -> usize {
        self.events.lock().unwrap().len()
    }

    pub fn is_empty(&self) -> bool {
        self.len() == 0
    }
}

impl Default for RingBuffer {
    fn default() -> Self {
        Self::new(512)
    }
}

/// Render the SSE wire frame for a buffered event (matches `sseWire`).
pub fn sse_wire(e: &BufferedEvent) -> String {
    let mut out = format!("id: {}\n", e.id);
    if let Some(ev) = &e.event {
        out.push_str(&format!("event: {ev}\n"));
    }
    out.push_str(&format!("data: {}\n\n", e.data));
    out
}

/// A topic bus: ring buffer (replay) + broadcast (live delivery).
#[derive(Clone)]
pub struct Bus {
    ring: std::sync::Arc<RingBuffer>,
    tx: tokio::sync::broadcast::Sender<BufferedEvent>,
}

impl Bus {
    /// Create a bus with a bounded live channel (the last `buf` events are
    /// kept for slow subscribers; overflow drops the oldest).
    pub fn new(buf: usize) -> Self {
        let ring = std::sync::Arc::new(RingBuffer::new(buf));
        let (tx, _) = tokio::sync::broadcast::channel(buf);
        Self { ring, tx }
    }

    /// Publish an event to the ring buffer + all live subscribers.
    pub fn publish(&self, event: Option<String>, data: serde_json::Value, at: i64) -> u64 {
        let id = self.ring.record(event.clone(), data.clone(), at);
        let e = BufferedEvent {
            id,
            event,
            data,
            at,
        };
        // Ignore send errors: a slow subscriber dropping is fine.
        let _ = self.tx.send(e);
        id
    }

    /// Subscribe to live events.
    pub fn subscribe(&self) -> tokio::sync::broadcast::Receiver<BufferedEvent> {
        self.tx.subscribe()
    }

    pub fn ring(&self) -> &RingBuffer {
        &self.ring
    }

    /// Build a replay frame: `id: N` of the highest + any missed events.
    pub fn replay_frame(&self, last_event_id: u64) -> String {
        let mut out = String::new();
        for e in self.ring.replay_since(last_event_id) {
            out.push_str(&sse_wire(&e));
        }
        out
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn ring_monotonic_and_replay() {
        let r = RingBuffer::new(4);
        let id1 = r.record(Some("a".into()), serde_json::json!(1), 100);
        let id2 = r.record(Some("b".into()), serde_json::json!(2), 101);
        assert_eq!(id1, 1);
        assert_eq!(id2, 2);
        let replay = r.replay_since(1);
        assert_eq!(replay.len(), 1);
        assert_eq!(replay[0].id, 2);
        assert_eq!(r.highest(), 2);
    }

    #[test]
    fn ring_capacity_trims() {
        let r = RingBuffer::new(2);
        for i in 0..5 {
            r.record(None, serde_json::json!(i), i as i64);
        }
        assert_eq!(r.len(), 2);
        let replay = r.replay_since(0);
        assert_eq!(replay.len(), 2);
        assert_eq!(replay[0].id, 4); // oldest two dropped
    }

    #[test]
    fn sse_wire_format() {
        let e = BufferedEvent {
            id: 7,
            event: Some("lockdown".into()),
            data: serde_json::json!({ "status": "active" }),
            at: 100,
        };
        let w = sse_wire(&e);
        assert!(w.starts_with("id: 7\n"));
        assert!(w.contains("event: lockdown\n"));
        assert!(w.contains("data: {"));
        assert!(w.ends_with("\n\n"));
    }

    #[tokio::test]
    async fn bus_publish_and_subscribe() {
        let bus = Bus::new(8);
        let mut rx = bus.subscribe();
        let id = bus.publish(Some("ev".into()), serde_json::json!({ "x": 1 }), 100);
        let got = rx.recv().await.unwrap();
        assert_eq!(got.id, id);
        assert_eq!(got.event.as_deref(), Some("ev"));
    }

    #[test]
    fn replay_frame_skips_seen() {
        let bus = Bus::new(8);
        bus.publish(None, serde_json::json!(0), 1);
        bus.publish(None, serde_json::json!(1), 2);
        let frame = bus.replay_frame(1); // seen up to id 1
        assert!(frame.starts_with("id: 2"));
    }
}
