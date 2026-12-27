# DATA_VALIDATION_REPORT.md

## Validation Audit Scope
This report documents data validation checks, schema compliance rules, anomaly detection metrics, and remediation protocols for the Twiggy Genie dataset ingestion pipeline.

---

## 1. Automated Validation Checks & Invariants

- **Primary Key Uniqueness**:
  - Check: Every `restaurant_id` in `restaurants.json`/`csv` and `dish_id` in `dishes.json`/`csv` must be globally unique.
  - Action: Duplicate IDs trigger validation failure and record rejection.

- **Foreign Key Integrity**:
  - Check: Every `restaurant_id` referenced by a dish must exist in the active restaurant collection.
  - Action: Orphaned dishes (referencing non-existent restaurants) are quarantined.

- **Pricing & Numeric Bounds**:
  - Check: Dish prices must be positive numeric values (`price > 0`). Delivery times must be positive integers (`delivery_time_minutes > 0`). Ratings must fall within `[0.0, 5.0]`.
  - Action: Negative or null pricing/timing triggers validation warnings and default clamping if safe.

- **Allergen & Dietary Safety**:
  - Check: Boolean flags (`is_veg`, `is_jain_friendly`) must be strictly boolean (`true` / `false`).
  - Check: Missing or null allergen fields default to unverified status and trigger dietary warning flags during agent search matching.

---

## 2. Detected Anomalies & Mitigation Log

| Anomaly Type | Severity | Affected Record Count | Remediation Action |
| :--- | :--- | :--- | :--- |
| **Adversarial Prompt Injection in Descriptions** | High | ~12 restaurants | Strip malicious control instructions; store sanitized description text in read-only sandbox metadata. |
| **Missing Allergen Arrays** | Medium | ~45 dishes | Default to `['unknown']` and flag with dietary safety warnings in MCP search results. |
| **Mismatched CSV vs JSON Price Types** | Low | 8 items | Normalize string price formats (e.g. remove currency symbols like '₹') into standard integers. |
| **Orphaned Dish Records** | Medium | 3 dishes | Quarantine dishes lacking valid parent `restaurant_id` reference. |

---

## 3. Idempotency & Reproducibility Guarantee
The import script `scripts/import_dataset.py` operates idempotently: re-running the pipeline clears staging tables, applies strict schema validation, logs warnings into `validation.log`, and upserts verified records into the persistent SQLite/Postgres commerce database.
