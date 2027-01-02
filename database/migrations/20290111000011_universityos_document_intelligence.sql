-- ============================================================================
-- 20281226000001_universityos_document_intelligence.sql
--
-- UniversityOS Document Intelligence Engine schema.
-- Generated from universityos/services/document_intelligence/pg_models.py
-- SQLAlchemy metadata. Idempotent (IF NOT EXISTS / ADD CONSTRAINT IF EXISTS).
--
-- FK targets: tenants/users/roles are the existing UniversityOS core
-- tables (present in prod); no competing identity is created here.
-- ============================================================================

CREATE TABLE IF NOT EXISTS documents (
	id VARCHAR(64) NOT NULL, 
	tenant_id VARCHAR(64) NOT NULL, 
	uploaded_by VARCHAR(64) NOT NULL, 
	filename VARCHAR(512) NOT NULL, 
	mime_type VARCHAR(256) NOT NULL, 
	size_bytes BIGINT NOT NULL, 
	sha256 VARCHAR(64) NOT NULL, 
	storage_key VARCHAR(512) NOT NULL, 
	status VARCHAR(32) NOT NULL, 
	context JSON, 
	created_at VARCHAR(64) NOT NULL, 
	page_count INTEGER NOT NULL, 
	retention_days INTEGER NOT NULL, 
	expires_at VARCHAR(64), 
	PRIMARY KEY (id), 
	FOREIGN KEY(tenant_id) REFERENCES tenants (id), 
	FOREIGN KEY(uploaded_by) REFERENCES users (id)
);

CREATE TABLE IF NOT EXISTS document_processing_runs (
	id VARCHAR(64) NOT NULL, 
	document_id VARCHAR(64) NOT NULL, 
	tenant_id VARCHAR(64) NOT NULL, 
	run_number INTEGER NOT NULL, 
	pipeline_version VARCHAR(32) NOT NULL, 
	status VARCHAR(32) NOT NULL, 
	stages JSON, 
	error_code VARCHAR(64), 
	started_at VARCHAR(64) NOT NULL, 
	completed_at VARCHAR(64), 
	correlation_id VARCHAR(64) NOT NULL, 
	PRIMARY KEY (id), 
	CONSTRAINT uq_runs_doc_run_number UNIQUE (document_id, run_number), 
	FOREIGN KEY(document_id) REFERENCES documents (id) ON DELETE CASCADE, 
	FOREIGN KEY(tenant_id) REFERENCES tenants (id)
);

CREATE TABLE IF NOT EXISTS extraction_artifacts (
	id VARCHAR(64) NOT NULL, 
	processing_run_id VARCHAR(64) NOT NULL, 
	document_id VARCHAR(64) NOT NULL, 
	page_number INTEGER NOT NULL, 
	artifact_type VARCHAR(32) NOT NULL, 
	content JSON, 
	content_hash VARCHAR(64) NOT NULL, 
	storage_key VARCHAR(512) NOT NULL, 
	PRIMARY KEY (id), 
	FOREIGN KEY(processing_run_id) REFERENCES document_processing_runs (id) ON DELETE CASCADE, 
	FOREIGN KEY(document_id) REFERENCES documents (id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS intelligence_results (
	id VARCHAR(64) NOT NULL, 
	processing_run_id VARCHAR(64) NOT NULL, 
	document_id VARCHAR(64) NOT NULL, 
	provider VARCHAR(128) NOT NULL, 
	model VARCHAR(128) NOT NULL, 
	prompt_version VARCHAR(32) NOT NULL, 
	task VARCHAR(128) NOT NULL, 
	result_json JSON, 
	status VARCHAR(32) NOT NULL, 
	confidence FLOAT, 
	usage JSON, 
	latency_ms INTEGER NOT NULL, 
	created_at VARCHAR(64) NOT NULL, 
	PRIMARY KEY (id), 
	FOREIGN KEY(processing_run_id) REFERENCES document_processing_runs (id) ON DELETE CASCADE, 
	FOREIGN KEY(document_id) REFERENCES documents (id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS validation_results (
	id VARCHAR(64) NOT NULL, 
	processing_run_id VARCHAR(64) NOT NULL, 
	document_id VARCHAR(64) NOT NULL, 
	rule_id VARCHAR(128) NOT NULL, 
	severity VARCHAR(16) NOT NULL, 
	field_path VARCHAR(512) NOT NULL, 
	result VARCHAR(16) NOT NULL, 
	message TEXT NOT NULL, 
	evidence_ref VARCHAR(64), 
	resolved BOOLEAN NOT NULL, 
	PRIMARY KEY (id), 
	FOREIGN KEY(processing_run_id) REFERENCES document_processing_runs (id) ON DELETE CASCADE, 
	FOREIGN KEY(document_id) REFERENCES documents (id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS change_sets (
	id VARCHAR(64) NOT NULL, 
	document_id VARCHAR(64) NOT NULL, 
	tenant_id VARCHAR(64) NOT NULL, 
	target_module VARCHAR(128) NOT NULL, 
	version INTEGER NOT NULL, 
	status VARCHAR(32) NOT NULL, 
	snapshot_hash VARCHAR(64) NOT NULL, 
	created_by VARCHAR(64) NOT NULL, 
	created_at VARCHAR(64) NOT NULL, 
	expires_at VARCHAR(64), 
	submitted_at VARCHAR(64), 
	PRIMARY KEY (id), 
	CONSTRAINT uq_changeset_doc_module_version UNIQUE (document_id, target_module, version), 
	FOREIGN KEY(document_id) REFERENCES documents (id) ON DELETE CASCADE, 
	FOREIGN KEY(tenant_id) REFERENCES tenants (id)
);

CREATE TABLE IF NOT EXISTS proposed_operations (
	id VARCHAR(64) NOT NULL, 
	change_set_id VARCHAR(64) NOT NULL, 
	target_module VARCHAR(128) NOT NULL, 
	target_entity VARCHAR(128) NOT NULL, 
	operation_type VARCHAR(16) NOT NULL, 
	target_id VARCHAR(128), 
	before_json JSON, 
	after_json JSON, 
	evidence_refs JSON, 
	validation_status VARCHAR(32) NOT NULL, 
	risk_level VARCHAR(16) NOT NULL, 
	status VARCHAR(32) NOT NULL, 
	PRIMARY KEY (id), 
	FOREIGN KEY(change_set_id) REFERENCES change_sets (id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS approval_requests (
	id VARCHAR(64) NOT NULL, 
	change_set_id VARCHAR(64) NOT NULL, 
	change_set_version INTEGER NOT NULL, 
	snapshot_hash VARCHAR(64) NOT NULL, 
	approver_id VARCHAR(64) NOT NULL, 
	approver_role VARCHAR(64) NOT NULL, 
	policy_version VARCHAR(32) NOT NULL, 
	decision VARCHAR(32) NOT NULL, 
	decided_at VARCHAR(64), 
	reason TEXT, 
	created_at VARCHAR(64) NOT NULL, 
	PRIMARY KEY (id), 
	CONSTRAINT uq_approval_cs_version_approver UNIQUE (change_set_id, change_set_version, approver_id), 
	FOREIGN KEY(change_set_id) REFERENCES change_sets (id) ON DELETE CASCADE, 
	FOREIGN KEY(approver_id) REFERENCES users (id)
);

CREATE TABLE IF NOT EXISTS execution_runs (
	id VARCHAR(64) NOT NULL, 
	change_set_id VARCHAR(64) NOT NULL, 
	change_set_version INTEGER NOT NULL, 
	snapshot_hash VARCHAR(64) NOT NULL, 
	idempotency_key VARCHAR(128) NOT NULL, 
	status VARCHAR(32) NOT NULL, 
	total_operations INTEGER NOT NULL, 
	succeeded INTEGER NOT NULL, 
	failed INTEGER NOT NULL, 
	skipped INTEGER NOT NULL, 
	started_at VARCHAR(64) NOT NULL, 
	completed_at VARCHAR(64), 
	result_json JSON, 
	PRIMARY KEY (id), 
	FOREIGN KEY(change_set_id) REFERENCES change_sets (id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS execution_operations (
	id VARCHAR(64) NOT NULL, 
	execution_run_id VARCHAR(64) NOT NULL, 
	operation_id VARCHAR(64), 
	target_module VARCHAR(128) NOT NULL, 
	target_entity VARCHAR(128) NOT NULL, 
	operation_type VARCHAR(16) NOT NULL, 
	result VARCHAR(16) NOT NULL, 
	error_message TEXT, 
	verified BOOLEAN NOT NULL, 
	before_hash VARCHAR(64), 
	after_hash VARCHAR(64), 
	transaction_ref VARCHAR(128), 
	PRIMARY KEY (id), 
	FOREIGN KEY(execution_run_id) REFERENCES execution_runs (id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS intelligence_audit_events (
	id VARCHAR(64) NOT NULL, 
	event_type VARCHAR(128) NOT NULL, 
	aggregate_type VARCHAR(64) NOT NULL, 
	aggregate_id VARCHAR(64) NOT NULL, 
	tenant_id VARCHAR(64) NOT NULL, 
	actor_id VARCHAR(64) NOT NULL, 
	actor_type VARCHAR(32) NOT NULL, 
	correlation_id VARCHAR(64) NOT NULL, 
	payload JSON, 
	occurred_at VARCHAR(64) NOT NULL, 
	PRIMARY KEY (id), 
	FOREIGN KEY(tenant_id) REFERENCES tenants (id)
);

CREATE TABLE IF NOT EXISTS module_schema_registry (
	module VARCHAR(128) NOT NULL, 
	version VARCHAR(32) NOT NULL, 
	description TEXT NOT NULL, 
	registered_at VARCHAR(64) NOT NULL, 
	registered_by VARCHAR(64), 
	PRIMARY KEY (module)
);

CREATE TABLE IF NOT EXISTS module_field_registry (
	id SERIAL NOT NULL, 
	module VARCHAR(128) NOT NULL, 
	entity VARCHAR(128) NOT NULL, 
	field_name VARCHAR(256) NOT NULL, 
	field_type VARCHAR(64) NOT NULL, 
	required BOOLEAN NOT NULL, 
	enum_values JSON, 
	description TEXT NOT NULL, 
	PRIMARY KEY (id), 
	CONSTRAINT uq_field_module_entity_name UNIQUE (module, entity, field_name)
);

CREATE TABLE IF NOT EXISTS module_validation_rules (
	id SERIAL NOT NULL, 
	module VARCHAR(128) NOT NULL, 
	entity VARCHAR(128) NOT NULL, 
	rule VARCHAR(128) NOT NULL, 
	field VARCHAR(256) NOT NULL, 
	description TEXT NOT NULL, 
	rule_json JSON, 
	PRIMARY KEY (id), 
	CONSTRAINT uq_rule_module_entity_rule_field UNIQUE (module, entity, rule, field)
);

CREATE TABLE IF NOT EXISTS module_write_adapters (
	id SERIAL NOT NULL, 
	adapter_name VARCHAR(128) NOT NULL, 
	module VARCHAR(128) NOT NULL, 
	entity VARCHAR(128) NOT NULL, 
	base_url VARCHAR(512) NOT NULL, 
	auth_ref VARCHAR(256) NOT NULL, 
	timeout_seconds FLOAT NOT NULL, 
	is_active BOOLEAN NOT NULL, 
	PRIMARY KEY (id)
);

CREATE TABLE IF NOT EXISTS approval_policies (
	policy_id VARCHAR(128) NOT NULL, 
	tenant_id VARCHAR(64), 
	current_version INTEGER NOT NULL, 
	description TEXT NOT NULL, 
	PRIMARY KEY (policy_id), 
	FOREIGN KEY(tenant_id) REFERENCES tenants (id)
);

CREATE TABLE IF NOT EXISTS approval_policy_versions (
	policy_id VARCHAR(128) NOT NULL, 
	version INTEGER NOT NULL, 
	auto_approve_low_risk BOOLEAN NOT NULL, 
	single_approver_medium BOOLEAN NOT NULL, 
	multi_approver_high INTEGER NOT NULL, 
	expiry_hours INTEGER NOT NULL, 
	min_approver_role VARCHAR(64) NOT NULL, 
	created_at VARCHAR(64) NOT NULL, 
	PRIMARY KEY (policy_id, version), 
	CONSTRAINT uq_policy_version UNIQUE (policy_id, version), 
	FOREIGN KEY(policy_id) REFERENCES approval_policies (policy_id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS document_evidence (
	id VARCHAR(64) NOT NULL, 
	document_id VARCHAR(64) NOT NULL, 
	processing_run_id VARCHAR(64) NOT NULL, 
	page INTEGER NOT NULL, 
	table_index INTEGER, 
	row INTEGER, 
	col INTEGER, 
	sheet VARCHAR(256), 
	cell VARCHAR(256), 
	original_text TEXT NOT NULL, 
	normalized_value JSON, 
	extraction_method VARCHAR(64) NOT NULL, 
	confidence FLOAT, 
	field_path VARCHAR(512) NOT NULL, 
	module VARCHAR(128) NOT NULL, 
	entity VARCHAR(128) NOT NULL, 
	field_name VARCHAR(256) NOT NULL, 
	source_ref VARCHAR(512) NOT NULL, 
	change_set_id VARCHAR(64), 
	operation_id VARCHAR(64), 
	finding_ids JSON, 
	PRIMARY KEY (id), 
	FOREIGN KEY(document_id) REFERENCES documents (id) ON DELETE CASCADE, 
	FOREIGN KEY(processing_run_id) REFERENCES document_processing_runs (id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS document_jobs (
	id VARCHAR(64) NOT NULL, 
	document_id VARCHAR(64) NOT NULL, 
	run_id VARCHAR(64), 
	task VARCHAR(128) NOT NULL, 
	status VARCHAR(32) NOT NULL, 
	attempt INTEGER NOT NULL, 
	max_attempts INTEGER NOT NULL, 
	correlation_id VARCHAR(64) NOT NULL, 
	idempotency_key VARCHAR(128), 
	lease_owner VARCHAR(128), 
	lease_expires_at VARCHAR(64), 
	next_run_at VARCHAR(64), 
	last_error TEXT, 
	payload JSON, 
	created_at VARCHAR(64) NOT NULL, 
	updated_at VARCHAR(64) NOT NULL, 
	PRIMARY KEY (id), 
	FOREIGN KEY(document_id) REFERENCES documents (id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS document_processing_events (
	id VARCHAR(64) NOT NULL, 
	document_id VARCHAR(64) NOT NULL, 
	processing_run_id VARCHAR(64), 
	stage VARCHAR(64) NOT NULL, 
	status VARCHAR(32) NOT NULL, 
	message TEXT NOT NULL, 
	detail JSON, 
	occurred_at VARCHAR(64) NOT NULL, 
	PRIMARY KEY (id), 
	FOREIGN KEY(document_id) REFERENCES documents (id) ON DELETE CASCADE, 
	FOREIGN KEY(processing_run_id) REFERENCES document_processing_runs (id) ON DELETE SET NULL
);

CREATE TABLE IF NOT EXISTS llm_provider_configs (
	provider_id VARCHAR(128) NOT NULL, 
	tenant_id VARCHAR(64), 
	name VARCHAR(256) NOT NULL, 
	endpoint_url VARCHAR(512) NOT NULL, 
	api_key_ref VARCHAR(256) NOT NULL, 
	default_model VARCHAR(128) NOT NULL, 
	status VARCHAR(32) NOT NULL, 
	max_tokens INTEGER NOT NULL, 
	timeout_seconds FLOAT NOT NULL, 
	concurrency INTEGER NOT NULL, 
	content_size_limit INTEGER NOT NULL, 
	max_pages_for_llm INTEGER NOT NULL, 
	PRIMARY KEY (provider_id), 
	FOREIGN KEY(tenant_id) REFERENCES tenants (id)
);

CREATE TABLE IF NOT EXISTS llm_usage_records (
	id VARCHAR(64) NOT NULL, 
	provider_id VARCHAR(128), 
	model VARCHAR(128) NOT NULL, 
	task VARCHAR(128) NOT NULL, 
	prompt_tokens INTEGER, 
	completion_tokens INTEGER, 
	latency_ms INTEGER, 
	correlation_id VARCHAR(64) NOT NULL, 
	usage JSON, 
	occurred_at VARCHAR(64) NOT NULL, 
	PRIMARY KEY (id), 
	FOREIGN KEY(provider_id) REFERENCES llm_provider_configs (provider_id) ON DELETE SET NULL
);

CREATE TABLE IF NOT EXISTS execution_compensations (
	id VARCHAR(64) NOT NULL, 
	execution_run_id VARCHAR(64) NOT NULL, 
	operation_id VARCHAR(64), 
	operation_type VARCHAR(16) NOT NULL, 
	compensation_action VARCHAR(32) NOT NULL, 
	status VARCHAR(32) NOT NULL, 
	error_message TEXT, 
	created_at VARCHAR(64) NOT NULL, 
	completed_at VARCHAR(64), 
	PRIMARY KEY (id), 
	FOREIGN KEY(execution_run_id) REFERENCES execution_runs (id) ON DELETE CASCADE
);

