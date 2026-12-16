use serde::{Deserialize, Serialize};
use uuid::Uuid;

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq, Eq)]
#[serde(rename_all = "snake_case")]
pub enum MissionStatus {
    Created,
    Queued,
    ContextAssembly,
    Planning,
    PolicyCheck,
    Executing,
    WaitingApproval,
    Retrying,
    RetryScheduled,
    Validating,
    Paused,
    Suspended,
    CancelRequested,
    Completed,
    Failed,
    Blocked,
    Cancelled,
    Expired,
}

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq, Eq)]
#[serde(rename_all = "snake_case")]
pub enum ExecutionMode {
    ReadOnly,
    WorkspaceWrite,
    ApprovalRequired,
}

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq, Eq)]
pub struct MissionScope {
    pub workspace_id: String,
    pub mode: ExecutionMode,
}

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq, Eq)]
pub struct ResourceBudget {
    pub max_steps: u32,
    pub max_retries: u8,
    pub timeout_seconds: u64,
}

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq, Eq)]
pub struct Mission {
    pub id: Uuid,
    pub tenant_id: Option<Uuid>,
    pub initiator_id: String,
    pub objective: String,
    pub scope: MissionScope,
    pub context_limit: u32,
    pub budget: ResourceBudget,
    pub status: MissionStatus,
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn test_mission_serialization_roundtrip() {
        let mission = Mission {
            id: Uuid::new_v4(),
            tenant_id: Some(Uuid::new_v4()),
            initiator_id: "usr_admin_01".to_string(),
            objective: "Inspect academic calendar".to_string(),
            scope: MissionScope {
                workspace_id: "academics".to_string(),
                mode: ExecutionMode::ReadOnly,
            },
            context_limit: 4096,
            budget: ResourceBudget {
                max_steps: 10,
                max_retries: 2,
                timeout_seconds: 300,
            },
            status: MissionStatus::Created,
        };

        let json = serde_json::to_string(&mission).unwrap();
        let deserialized: Mission = serde_json::from_str(&json).unwrap();
        assert_eq!(mission, deserialized);
    }
}
