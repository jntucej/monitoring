//! Campus presence: the authoritative IN/OUT/UNKNOWN split per branch and
//! hostel block, the named person roster, and the at-risk cohorts.
//!
//! Mirrors `GET /api/admin/presence` exactly:
//! - source of truth is `campus_occupancy` joined to `users` + `student_details`
//! - a missing occupancy row is reported as UNKNOWN, never fabricated
//! - "in class today" is `EXISTS(attendance_records … status='present')`
//! - at-risk = hostel student IN campus but not in class, or OUT with no class
//!
//! `PresenceSource` is the injectable seam: an in-memory source for tests,
//! a Postgres source (SQLx runtime API, no macros) for production.

use async_trait::async_trait;
use chrono::SecondsFormat;
use serde::{Deserialize, Serialize};
use sqlx::postgres::PgPool;
use sqlx::Row;

/// One IN/OUT/UNKNOWN bucket (branch or hostel block).
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
pub struct SplitRow {
    pub key: String,
    pub label: String,
    pub inside: i64,
    pub outside: i64,
    pub unknown: i64,
    pub total: i64,
}

/// Grand totals across staff + students.
#[derive(Debug, Clone, Default, PartialEq, Eq, Serialize, Deserialize)]
pub struct PresenceTotals {
    pub inside: i64,
    pub outside: i64,
    pub unknown: i64,
    pub total: i64,
}

/// A named roster row (the clickable per-person record).
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
pub struct PresencePerson {
    pub id: String,
    pub name: String,
    pub unique_id: String,
    pub role: String,
    pub branch_key: String,
    pub branch_label: String,
    pub hostel_block: Option<String>,
    pub campus_state: String,
    pub in_class_today: bool,
    pub is_hostel_student: bool,
}

/// A compact at-risk entry (id + display context).
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
pub struct AtRiskEntry {
    pub id: String,
    pub name: String,
    pub unique_id: String,
    pub branch: String,
    pub hostel_block: Option<String>,
}

#[derive(Debug, Clone, Default, PartialEq, Eq, Serialize, Deserialize)]
pub struct AtRiskCounts {
    pub in_hostel_not_in_class: i64,
    pub out_no_checkin: i64,
}

#[derive(Debug, Clone, Default, PartialEq, Eq, Serialize, Deserialize)]
pub struct AtRisk {
    pub in_hostel_not_in_class: Vec<AtRiskEntry>,
    pub out_no_checkin: Vec<AtRiskEntry>,
    pub counts: AtRiskCounts,
}

/// The full presence payload, serialized exactly as the TS BFF returns it.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
pub struct PresenceSnapshot {
    #[serde(rename = "byBranch")]
    pub by_branch: Vec<SplitRow>,
    #[serde(rename = "byHostelBlock")]
    pub by_hostel_block: Vec<SplitRow>,
    pub totals: PresenceTotals,
    pub people: Vec<PresencePerson>,
    #[serde(rename = "atRisk")]
    pub at_risk: AtRisk,
    pub generated_at: String,
}

impl PresenceSnapshot {
    /// Assemble the snapshot from the three query result sets. Totals and the
    /// at-risk cohorts are derived here so every source produces identical
    /// semantics (no drift between memory and Postgres).
    pub fn assemble(
        by_branch: Vec<SplitRow>,
        by_hostel_block: Vec<SplitRow>,
        people: Vec<PresencePerson>,
        generated_at: String,
    ) -> Self {
        let totals = by_branch
            .iter()
            .fold(PresenceTotals::default(), |mut acc, r| {
                acc.inside += r.inside;
                acc.outside += r.outside;
                acc.unknown += r.unknown;
                acc.total += r.total;
                acc
            });

        let in_hostel_not_in_class: Vec<AtRiskEntry> = people
            .iter()
            .filter(|p| {
                p.role == "student"
                    && p.is_hostel_student
                    && p.campus_state == "IN"
                    && !p.in_class_today
            })
            .map(entry)
            .collect();
        let out_no_checkin: Vec<AtRiskEntry> = people
            .iter()
            .filter(|p| {
                p.role == "student"
                    && p.is_hostel_student
                    && p.campus_state == "OUT"
                    && !p.in_class_today
            })
            .map(entry)
            .collect();

        Self {
            by_branch,
            by_hostel_block,
            totals,
            people,
            at_risk: AtRisk {
                counts: AtRiskCounts {
                    in_hostel_not_in_class: in_hostel_not_in_class.len() as i64,
                    out_no_checkin: out_no_checkin.len() as i64,
                },
                in_hostel_not_in_class,
                out_no_checkin,
            },
            generated_at,
        }
    }
}

fn entry(p: &PresencePerson) -> AtRiskEntry {
    AtRiskEntry {
        id: p.id.clone(),
        name: p.name.clone(),
        unique_id: p.unique_id.clone(),
        branch: p.branch_label.clone(),
        hostel_block: p.hostel_block.clone(),
    }
}

fn now_iso() -> String {
    chrono::Utc::now().to_rfc3339_opts(SecondsFormat::Millis, true)
}

/// Injected presence data source.
#[async_trait]
pub trait PresenceSource: Send + Sync {
    async fn snapshot(&self) -> Result<PresenceSnapshot, String>;
}

/// In-memory source for tests / offline builds.
pub struct MemoryPresenceSource {
    snapshot: PresenceSnapshot,
}

impl MemoryPresenceSource {
    pub fn new(snapshot: PresenceSnapshot) -> Self {
        Self { snapshot }
    }

    /// Empty snapshot (no roster) — the offline default.
    pub fn empty() -> Self {
        Self {
            snapshot: PresenceSnapshot::assemble(vec![], vec![], vec![], now_iso()),
        }
    }
}

#[async_trait]
impl PresenceSource for MemoryPresenceSource {
    async fn snapshot(&self) -> Result<PresenceSnapshot, String> {
        Ok(self.snapshot.clone())
    }
}

const BY_BRANCH_SQL: &str = "\
SELECT
    COALESCE(u.department_id, sd.department, 'unassigned') AS key,
    COUNT(*) FILTER (WHERE co.current_status = 'IN')  AS inside,
    COUNT(*) FILTER (WHERE co.current_status = 'OUT') AS outside,
    COUNT(*) FILTER (WHERE co.current_status IS NULL) AS unknown,
    COUNT(*) AS total
   FROM public.users u
   LEFT JOIN public.student_details sd ON sd.user_id = u.id
   LEFT JOIN public.campus_occupancy co ON co.user_id = u.id
  WHERE u.role IN ('student', 'staff', 'hod', 'faculty')
    AND u.status = 'ACTIVE'
  GROUP BY 1
  ORDER BY total DESC";

const BY_BLOCK_SQL: &str = "\
SELECT
    COALESCE(btrim(sd.hostel_block), 'day_scholar') AS key,
    COUNT(*) FILTER (WHERE co.current_status = 'IN')  AS inside,
    COUNT(*) FILTER (WHERE co.current_status = 'OUT') AS outside,
    COUNT(*) FILTER (WHERE co.current_status IS NULL) AS unknown,
    COUNT(*) AS total
   FROM public.users u
   LEFT JOIN public.student_details sd ON sd.user_id = u.id
   LEFT JOIN public.campus_occupancy co ON co.user_id = u.id
  WHERE u.role = 'student'
    AND u.status = 'ACTIVE'
  GROUP BY 1
  ORDER BY total DESC";

const PEOPLE_SQL: &str = "\
SELECT u.id, u.name, u.unique_id, u.role,
       COALESCE(dep.code, 'UNASSIGNED') AS branch_key,
       COALESCE(dep.code, 'Unassigned') AS branch_label,
       sd.hostel_block,
       CASE co.current_status WHEN 'IN' THEN 'IN' WHEN 'OUT' THEN 'OUT' ELSE 'UNKNOWN' END AS campus_state,
       EXISTS (SELECT 1 FROM public.attendance_records ar
                WHERE ar.person_id = u.id AND ar.date = CURRENT_DATE
                  AND LOWER(ar.status) = 'present') AS in_class_today,
       (sd.hostel_block IS NOT NULL AND u.role = 'student') AS is_hostel_student
  FROM public.users u
  LEFT JOIN public.student_details sd ON sd.user_id = u.id
  LEFT JOIN public.campus_occupancy co ON co.user_id = u.id
  LEFT JOIN public.departments dep
       ON dep.code = COALESCE(u.department_id, sd.department)
 WHERE u.role IN ('student', 'staff', 'hod', 'faculty')
   AND u.status = 'ACTIVE'
 ORDER BY dep.code ASC, u.name ASC";

/// Postgres-backed presence source against `public.users`,
/// `student_details`, `campus_occupancy`, `departments`, `attendance_records`.
pub struct PgPresenceSource {
    pool: PgPool,
}

impl PgPresenceSource {
    pub fn new(pool: PgPool) -> Self {
        Self { pool }
    }

    async fn split_rows(&self, sql: &str, block: bool) -> Result<Vec<SplitRow>, String> {
        let rows = sqlx::query(sql)
            .fetch_all(&self.pool)
            .await
            .map_err(|e| format!("presence query failed: {e}"))?;

        rows.iter()
            .map(|r| {
                let key: String = r.try_get("key").map_err(|e| e.to_string())?;
                let label = if block {
                    if key == "day_scholar" {
                        "Day scholar".to_string()
                    } else {
                        key.clone()
                    }
                } else if key == "unassigned" {
                    "Unassigned".to_string()
                } else {
                    key.clone()
                };
                Ok(SplitRow {
                    label,
                    key,
                    inside: r.try_get("inside").map_err(|e| e.to_string())?,
                    outside: r.try_get("outside").map_err(|e| e.to_string())?,
                    unknown: r.try_get("unknown").map_err(|e| e.to_string())?,
                    total: r.try_get("total").map_err(|e| e.to_string())?,
                })
            })
            .collect()
    }

    async fn people_rows(&self) -> Result<Vec<PresencePerson>, String> {
        let rows = sqlx::query(PEOPLE_SQL)
            .fetch_all(&self.pool)
            .await
            .map_err(|e| format!("presence people query failed: {e}"))?;

        rows.iter()
            .map(|r| {
                let id: sqlx::types::Uuid = r.try_get("id").map_err(|e| e.to_string())?;
                Ok(PresencePerson {
                    id: id.to_string(),
                    name: r.try_get("name").map_err(|e| e.to_string())?,
                    unique_id: r.try_get("unique_id").map_err(|e| e.to_string())?,
                    role: r.try_get("role").map_err(|e| e.to_string())?,
                    branch_key: r.try_get("branch_key").map_err(|e| e.to_string())?,
                    branch_label: r.try_get("branch_label").map_err(|e| e.to_string())?,
                    hostel_block: r.try_get("hostel_block").map_err(|e| e.to_string())?,
                    campus_state: r.try_get("campus_state").map_err(|e| e.to_string())?,
                    in_class_today: r.try_get("in_class_today").map_err(|e| e.to_string())?,
                    is_hostel_student: r.try_get("is_hostel_student").map_err(|e| e.to_string())?,
                })
            })
            .collect()
    }
}

#[async_trait]
impl PresenceSource for PgPresenceSource {
    async fn snapshot(&self) -> Result<PresenceSnapshot, String> {
        let by_branch = self.split_rows(BY_BRANCH_SQL, false).await?;
        let by_hostel_block = self.split_rows(BY_BLOCK_SQL, true).await?;
        let people = self.people_rows().await?;
        Ok(PresenceSnapshot::assemble(
            by_branch,
            by_hostel_block,
            people,
            now_iso(),
        ))
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    fn person(
        id: &str,
        role: &str,
        hostel: Option<&str>,
        state: &str,
        in_class: bool,
    ) -> PresencePerson {
        PresencePerson {
            id: id.into(),
            name: format!("Person {id}"),
            unique_id: format!("U-{id}"),
            role: role.into(),
            branch_key: "CSE".into(),
            branch_label: "CSE".into(),
            hostel_block: hostel.map(str::to_string),
            campus_state: state.into(),
            in_class_today: in_class,
            is_hostel_student: hostel.is_some() && role == "student",
        }
    }

    #[test]
    fn assemble_computes_totals_and_at_risk() {
        let splits = vec![
            SplitRow {
                key: "CSE".into(),
                label: "CSE".into(),
                inside: 2,
                outside: 1,
                unknown: 0,
                total: 3,
            },
            SplitRow {
                key: "IT".into(),
                label: "IT".into(),
                inside: 1,
                outside: 0,
                unknown: 1,
                total: 2,
            },
        ];
        let people = vec![
            person("1", "student", Some("BOYS-2"), "IN", false), // at risk
            person("2", "student", Some("GIRLS-1"), "IN", true), // fine
            person("3", "student", Some("BOYS-2"), "OUT", false), // at risk
            person("4", "faculty", None, "IN", true),            // not a student
        ];
        let snap = PresenceSnapshot::assemble(splits, vec![], people, "now".into());
        assert_eq!(
            snap.totals,
            PresenceTotals {
                inside: 3,
                outside: 1,
                unknown: 1,
                total: 5
            }
        );
        assert_eq!(snap.at_risk.counts.in_hostel_not_in_class, 1);
        assert_eq!(snap.at_risk.counts.out_no_checkin, 1);
        assert_eq!(snap.at_risk.in_hostel_not_in_class[0].id, "1");
        assert_eq!(snap.at_risk.out_no_checkin[0].id, "3");
        assert_eq!(snap.at_risk.in_hostel_not_in_class[0].branch, "CSE");
    }

    #[test]
    fn missing_occupancy_is_unknown_not_out() {
        let p = person("9", "student", None, "UNKNOWN", false);
        assert_eq!(p.campus_state, "UNKNOWN");
        let snap = PresenceSnapshot::assemble(
            vec![SplitRow {
                key: "CSE".into(),
                label: "CSE".into(),
                inside: 0,
                outside: 0,
                unknown: 1,
                total: 1,
            }],
            vec![],
            vec![p],
            "now".into(),
        );
        assert_eq!(snap.totals.unknown, 1);
        assert_eq!(snap.totals.outside, 0);
    }

    #[tokio::test]
    async fn memory_source_returns_snapshot() {
        let snap = PresenceSnapshot::assemble(vec![], vec![], vec![], "now".into());
        let src = MemoryPresenceSource::new(snap.clone());
        assert_eq!(src.snapshot().await.unwrap(), snap);
    }

    #[test]
    fn queries_use_the_real_department_column() {
        // Regression guard: `student_details.department_id` does not exist in
        // the schema (branch lives on `users.department_id` with a
        // `student_details.department` fallback). Using the phantom column made
        // the real endpoint return empty splits.
        for sql in [BY_BRANCH_SQL, PEOPLE_SQL] {
            assert!(
                sql.contains("u.department_id"),
                "missing users.department_id"
            );
            assert!(
                !sql.contains("sd.department_id"),
                "phantom student_details.department_id reintroduced"
            );
        }
    }
}
