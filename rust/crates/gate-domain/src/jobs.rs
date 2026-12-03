//! Background-job scheduling model (worker loop + idempotent jobs).
//!
//! Mirrors the `worker/index.mjs` autonomous SRE loop at the *model* level:
//! a job has a schedule, a last-run timestamp, and an idempotency key so a
//! re-run in the same window is a no-op. No live restart/deploy is performed
//! here — that stays DB/infra-gated.

use serde::{Deserialize, Serialize};

/// Job state (the worker loop's state machine).
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "snake_case")]
pub enum JobState {
    Idle,
    Running,
    Done,
    Failed,
}

impl JobState {
    /// Legal transitions (the worker loop is fail-safe: a failed job can be
    /// re-run, a running job finishes to done/failed, idle starts).
    pub fn can_transition(self, to: JobState) -> bool {
        match (self, to) {
            (JobState::Idle, JobState::Running) => true,
            (JobState::Running, JobState::Done | JobState::Failed) => true,
            (JobState::Failed, JobState::Idle) => true, // backoff -> retry
            (JobState::Done, JobState::Idle) => true,   // schedule tick
            _ => false,
        }
    }
}

/// A scheduled job definition.
#[derive(Debug, Clone, Serialize, Deserialize, PartialEq, Eq)]
pub struct Job {
    pub id: String,
    /// Interval in seconds (0 = run-once / manual).
    pub interval_secs: i64,
    pub state: JobState,
    /// Last successful/any run timestamp.
    pub last_run: Option<i64>,
    /// Idempotency key: a run within the same window is a no-op.
    pub run_window_secs: i64,
}

impl Job {
    pub fn new(id: &str, interval_secs: i64, run_window_secs: i64) -> Self {
        Self {
            id: id.into(),
            interval_secs,
            state: JobState::Idle,
            last_run: None,
            run_window_secs,
        }
    }

    /// Is this job due to run at `now`? (idle state + interval elapsed)
    pub fn is_due(&self, now: i64) -> bool {
        if self.state != JobState::Idle {
            return false;
        }
        if self.interval_secs == 0 {
            // manual/once: due only if never run
            self.last_run.is_none()
        } else {
            match self.last_run {
                None => true,
                Some(last) => now - last >= self.interval_secs,
            }
        }
    }

    /// Idempotency: would a run at `now` be a duplicate (within the window)?
    pub fn is_duplicate_run(&self, now: i64) -> bool {
        match self.last_run {
            None => false,
            Some(last) => self.run_window_secs > 0 && now - last < self.run_window_secs,
        }
    }

    /// Start the job (idle -> running).
    pub fn start(&mut self) -> bool {
        if self.state.can_transition(JobState::Running) {
            self.state = JobState::Running;
            true
        } else {
            false
        }
    }

    /// Finish the job (running -> done/failed), stamping last_run.
    pub fn finish(&mut self, success: bool, now: i64) -> JobState {
        self.state = if success {
            JobState::Done
        } else {
            JobState::Failed
        };
        self.last_run = Some(now);
        self.state
    }
}

/// A worker loop that tracks a set of jobs + their last-run timestamps.
#[derive(Debug, Clone, Default)]
pub struct WorkerLoop {
    pub jobs: Vec<Job>,
}

impl WorkerLoop {
    pub fn new() -> Self {
        Self::default()
    }

    /// Which jobs are due at `now` (and not duplicate-run)?
    pub fn due_jobs(&self, now: i64) -> Vec<String> {
        self.jobs
            .iter()
            .filter(|j| j.is_due(now) && !j.is_duplicate_run(now))
            .map(|j| j.id.clone())
            .collect()
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    fn job() -> Job {
        Job::new("backup", 3600, 300)
    }

    #[test]
    fn state_machine_legal_moves() {
        assert!(JobState::Idle.can_transition(JobState::Running));
        assert!(JobState::Running.can_transition(JobState::Done));
        assert!(JobState::Running.can_transition(JobState::Failed));
        assert!(JobState::Failed.can_transition(JobState::Idle));
        // illegal: idle -> done
        assert!(!JobState::Idle.can_transition(JobState::Done));
        // terminal-ish: done -> running is illegal
        assert!(!JobState::Done.can_transition(JobState::Running));
    }

    #[test]
    fn due_and_idempotency() {
        let mut j = job();
        assert!(j.is_due(0)); // never run
        j.last_run = Some(100);
        // within the 300s run window -> duplicate
        assert!(j.is_duplicate_run(200));
        // interval 3600, last 100, now 3700 -> due again
        assert!(j.is_due(3700));
    }

    #[test]
    fn start_finish_cycle() {
        let mut j = job();
        assert!(j.start());
        assert_eq!(j.finish(true, 100), JobState::Done);
        assert_eq!(j.last_run, Some(100));
        // after done, back to idle on schedule tick
        assert!(j.state.can_transition(JobState::Idle));
    }

    #[test]
    fn worker_loop_reports_due_only() {
        let mut loop_ = WorkerLoop::new();
        loop_.jobs.push(job()); // due, last_run None
        loop_.jobs.push(Job::new("manual", 0, 0)); // manual once, never run -> due
        let due = loop_.due_jobs(0);
        assert_eq!(due.len(), 2);
    }

    #[test]
    fn duplicate_not_relisted() {
        let mut j = job();
        j.last_run = Some(100);
        // within run window + not due -> not in due list
        let mut loop_ = WorkerLoop::new();
        loop_.jobs.push(j);
        assert!(loop_.due_jobs(200).is_empty());
    }
}
