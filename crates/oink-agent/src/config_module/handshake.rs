//! Per-link C0 admission progress. Human pairing owns a separate session table.
use oink_network::{
    admission::{GreetingSession, Peer},
    group_state::State,
    link::{Direction, SendStream},
};
use std::{
    collections::VecDeque,
    time::{Duration, Instant},
};
pub(super) struct Link {
    pub peer_boot: oink_foundation::session::Boot,
    pub direction: Direction,
    pub path: oink_network::link::LinkPath,
    pub remote: Option<std::net::SocketAddr>,
    pub greeting: GreetingSession,
    pub peer: Option<Peer>,
    pub sent: Option<State>,
    pub accepted: Option<State>,
    pub ready: bool,
    pub admitted_anchor: Option<oink_network::roster::Anchor>,
    pub departing: bool,
    pub tx: SendStream,
    pub reader: tokio::task::JoinHandle<()>,
    pub outbox: VecDeque<Vec<u8>>,
    pub deadline: Option<Instant>,
    pub deadline_armed_at: Option<Instant>,
}
impl Link {
    pub(super) fn arm_deadline(&mut self, duration: Duration) {
        let now = Instant::now();
        self.deadline = Some(now + duration);
        self.deadline_armed_at = Some(now);
    }
    pub(super) fn clear_deadline(&mut self) {
        self.deadline = None;
        self.deadline_armed_at = None;
    }
}
