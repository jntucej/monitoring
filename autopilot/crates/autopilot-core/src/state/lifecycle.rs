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
            Self::Completed => "mission.completed",
            Self::Failed => "mission.failed",
            Self::Cancelled => "mission.cancelled",
            Self::Expired => "mission.expired",
        }
    }
}

pub fn validate_transition(from: &crate::MissionStatus, to: &crate::MissionStatus) -> bool {
    use crate::MissionStatus::*;
    match (from, to) {
        (Created, Queued) => true,
        (Queued, ContextAssembly) => true,
        (ContextAssembly, Planning) => true,
        (Planning, PolicyCheck) => true,
        (PolicyCheck, Executing) | (PolicyCheck, WaitingApproval) => true,
        (WaitingApproval, Executing) | (WaitingApproval, Cancelled) | (WaitingApproval, Failed) => true,
        (Executing, Retrying) | (Executing, Validating) | (Executing, Failed) | (Executing, Blocked) => true,
        (Retrying, Executing) | (Retrying, Failed) => true,
        (Validating, Completed) | (Validating, Failed) => true,
        _ if to == &Cancelled || to == &Expired => true,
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
    }
}
