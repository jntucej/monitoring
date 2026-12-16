use serde::{Deserialize, Serialize};

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq, Eq)]
#[serde(rename_all = "snake_case")]
pub enum MissionEventTypes {
    MissionCreated,
    MissionQueued,
    ContextAssemblyStarted,
    ContextAssemblyCompleted,
    PlanningStarted,
    PlanningCompleted,
    PolicyCheckPassed,
    PolicyCheckFailed,
    ExecutionStarted,
    WorkerTaskAssigned,
    WorkerTaskCompleted,
    WorkerTaskFailed,
    WaitingApproval,
    Approved,
    Rejected,
    Validating,
    Paused,
    Resumed,
    Suspended,
    CancelRequested,
    RetryScheduled,
    Completed,
    Failed,
    Cancelled,
    Expired,
}

impl MissionEventTypes {
    pub fn as_str(&self) -> &'static str {
        match self {
            Self::MissionCreated => "mission.created",
            Self::MissionQueued => "mission.queued",
            Self::ContextAssemblyStarted => "mission.context_assembly.started",
            Self::ContextAssemblyCompleted => "mission.context_assembly.completed",
            Self::PlanningStarted => "mission.planning.started",
            Self::PlanningCompleted => "mission.planning.completed",
            Self::PolicyCheckPassed => "mission.policy_check.passed",
            Self::PolicyCheckFailed => "mission.policy_check.failed",
            Self::ExecutionStarted => "mission.execution.started",
            Self::WorkerTaskAssigned => "mission.worker_task.assigned",
            Self::WorkerTaskCompleted => "mission.worker_task.completed",
            Self::WorkerTaskFailed => "mission.worker_task.failed",
            Self::WaitingApproval => "mission.waiting_approval",
            Self::Approved => "mission.approved",
            Self::Rejected => "mission.rejected",
            Self::Validating => "mission.validating",
            Self::Paused => "mission.paused",
            Self::Resumed => "mission.resumed",
            Self::Suspended => "mission.suspended",
            Self::CancelRequested => "mission.cancel_requested",
            Self::RetryScheduled => "mission.retry_scheduled",
            Self::Completed => "mission.completed",
            Self::Failed => "mission.failed",
            Self::Cancelled => "mission.cancelled",
            Self::Expired => "mission.expired",
        }
    }
}

pub fn validate_transition(from: &crate::MissionStatus, to: &crate::MissionStatus) -> bool {
    use crate::MissionStatus::*;

    // Terminal states can never leave their state.
    if matches!(from, Completed | Failed | Cancelled | Expired) {
        return false;
    }

    match (from, to) {
        (Created, Queued) => true,
        (Queued, ContextAssembly) | (Queued, Paused) | (Queued, CancelRequested) | (Queued, Suspended) => true,
        (ContextAssembly, Planning) | (ContextAssembly, Paused) | (ContextAssembly, CancelRequested) => true,
        (Planning, PolicyCheck) | (Planning, Paused) | (Planning, CancelRequested) => true,
        (PolicyCheck, Executing) | (PolicyCheck, WaitingApproval) | (PolicyCheck, Paused) | (PolicyCheck, CancelRequested) => true,
        (WaitingApproval, Executing) | (WaitingApproval, Cancelled) | (WaitingApproval, Failed)
        | (WaitingApproval, Paused) | (WaitingApproval, CancelRequested) | (WaitingApproval, Suspended) => true,
        (Executing, Retrying) | (Executing, RetryScheduled) | (Executing, Validating) | (Executing, Failed)
        | (Executing, Blocked) | (Executing, Paused) | (Executing, CancelRequested) | (Executing, Suspended) => true,
        (Retrying, Executing) | (Retrying, RetryScheduled) | (Retrying, Failed)
        | (Retrying, Paused) | (Retrying, CancelRequested) | (Retrying, Suspended) => true,
        (RetryScheduled, Executing) | (RetryScheduled, Retrying) | (RetryScheduled, Failed)
        | (RetryScheduled, Paused) | (RetryScheduled, CancelRequested) => true,
        (Validating, Completed) | (Validating, Failed) | (Validating, Paused) | (Validating, CancelRequested) => true,
        (Paused, Queued) | (Paused, Executing) | (Paused, Cancelled) | (Paused, CancelRequested)
        | (Paused, Suspended) | (Paused, Failed) => true,
        (Suspended, Paused) | (Suspended, Queued) | (Suspended, Cancelled)
        | (Suspended, CancelRequested) | (Suspended, Failed) | (Suspended, Executing) => true,
        (CancelRequested, Cancelled) | (CancelRequested, Failed) => true,
        (Blocked, Queued) | (Blocked, Paused) | (Blocked, CancelRequested) | (Blocked, Cancelled) | (Blocked, Failed) => true,
        (_, Expired) => true,
        _ => false,
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::MissionStatus;

    #[test]
    fn test_valid_transitions() {
        assert!(validate_transition(&MissionStatus::Created, &MissionStatus::Queued));
        assert!(validate_transition(&MissionStatus::Queued, &MissionStatus::ContextAssembly));
        assert!(validate_transition(&MissionStatus::ContextAssembly, &MissionStatus::Planning));
        assert!(validate_transition(&MissionStatus::Planning, &MissionStatus::PolicyCheck));
        assert!(validate_transition(&MissionStatus::PolicyCheck, &MissionStatus::Executing));
        assert!(validate_transition(&MissionStatus::Executing, &MissionStatus::Validating));
        assert!(validate_transition(&MissionStatus::Validating, &MissionStatus::Completed));
    }

    #[test]
    fn test_invalid_transitions() {
        assert!(!validate_transition(&MissionStatus::Created, &MissionStatus::Completed));
        assert!(!validate_transition(&MissionStatus::Completed, &MissionStatus::Executing));
        assert!(!validate_transition(&MissionStatus::Cancelled, &MissionStatus::Queued));
        assert!(!validate_transition(&MissionStatus::Failed, &MissionStatus::Paused));
    }

    #[test]
    fn test_pause_resume_cancel_request_suspend_retry_schedule() {
        assert!(validate_transition(&MissionStatus::Executing, &MissionStatus::Paused));
        assert!(validate_transition(&MissionStatus::Paused, &MissionStatus::Executing));
        assert!(validate_transition(&MissionStatus::Executing, &MissionStatus::CancelRequested));
        assert!(validate_transition(&MissionStatus::CancelRequested, &MissionStatus::Cancelled));
        assert!(!validate_transition(&MissionStatus::CancelRequested, &MissionStatus::Executing));
        assert!(validate_transition(&MissionStatus::Executing, &MissionStatus::Suspended));
        assert!(validate_transition(&MissionStatus::Suspended, &MissionStatus::Paused));
        assert!(validate_transition(&MissionStatus::Executing, &MissionStatus::RetryScheduled));
        assert!(validate_transition(&MissionStatus::RetryScheduled, &MissionStatus::Executing));
        assert!(!validate_transition(&MissionStatus::Created, &MissionStatus::Paused));
    }

    #[test]
    fn test_new_event_type_strings() {
        assert_eq!(MissionEventTypes::Paused.as_str(), "mission.paused");
        assert_eq!(MissionEventTypes::CancelRequested.as_str(), "mission.cancel_requested");
        assert_eq!(MissionEventTypes::Suspended.as_str(), "mission.suspended");
        assert_eq!(MissionEventTypes::RetryScheduled.as_str(), "mission.retry_scheduled");
    }
}
