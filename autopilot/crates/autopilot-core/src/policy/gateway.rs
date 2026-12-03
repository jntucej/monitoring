use serde::{Deserialize, Serialize};

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq, Eq)]
#[serde(rename_all = "snake_case")]
pub enum RiskLevel {
    ReadOnly,
    LowImpact,
    Consequential,
    Critical,
}

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq, Eq)]
pub struct PolicyCheckRequest {
    pub tenant_id: Option<uuid::Uuid>,
    pub initiator_id: String,
    pub action_type: String,
    pub target_resource: String,
    pub risk_level: RiskLevel,
    pub is_approved: bool,
}

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq, Eq)]
pub struct PolicyCheckResult {
    pub allowed: bool,
    pub requires_approval: bool,
    pub reason: String,
}

pub fn evaluate_policy(req: &PolicyCheckRequest) -> PolicyCheckResult {
    match req.risk_level {
        RiskLevel::ReadOnly | RiskLevel::LowImpact => PolicyCheckResult {
            allowed: true,
            requires_approval: false,
            reason: "Action is within permitted automatic risk tier.".to_string(),
        },
        RiskLevel::Consequential => {
            if req.is_approved {
                PolicyCheckResult {
                    allowed: true,
                    requires_approval: false,
                    reason: "Consequential action approved by quorum/principal.".to_string(),
                }
            } else {
                PolicyCheckResult {
                    allowed: false,
                    requires_approval: true,
                    reason: "Consequential action requires explicit approval.".to_string(),
                }
            }
        }
        RiskLevel::Critical => PolicyCheckResult {
            allowed: false,
            requires_approval: true,
            reason: "Critical actions are restricted and denied by default without elevated credentials.".to_string(),
        },
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn test_policy_evaluation() {
        let read_req = PolicyCheckRequest {
            tenant_id: None,
            initiator_id: "usr_1".to_string(),
            action_type: "read_calendar".to_string(),
            target_resource: "calendar".to_string(),
            risk_level: RiskLevel::ReadOnly,
            is_approved: false,
        };
        let res = evaluate_policy(&read_req);
        assert!(res.allowed);
        assert!(!res.requires_approval);

        let cons_req = PolicyCheckRequest {
            tenant_id: None,
            initiator_id: "usr_1".to_string(),
            action_type: "send_notice".to_string(),
            target_resource: "notice_board".to_string(),
            risk_level: RiskLevel::Consequential,
            is_approved: false,
        };
        let cons_res = evaluate_policy(&cons_req);
        assert!(!cons_res.allowed);
        assert!(cons_res.requires_approval);
    }
}
