CREATE EXTENSION IF NOT EXISTS "pgcrypto";

CREATE TABLE IF NOT EXISTS presence_devices (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    external_id TEXT,
    vendor TEXT NOT NULL,
    model TEXT,
    serial_number TEXT,
    firmware TEXT,
    adapter TEXT NOT NULL,
    transport TEXT NOT NULL,
    address TEXT,
    capabilities JSONB NOT NULL DEFAULT '[]',
    location JSONB NOT NULL DEFAULT '{}',
    status TEXT NOT NULL DEFAULT 'discovered',
    trust_level TEXT NOT NULL DEFAULT 'unknown',
    last_seen_at TIMESTAMPTZ,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    UNIQUE(vendor, serial_number)
);

CREATE INDEX IF NOT EXISTS idx_presence_devices_status ON presence_devices(status);
CREATE INDEX IF NOT EXISTS idx_presence_devices_adapter ON presence_devices(adapter);

CREATE TABLE IF NOT EXISTS presence_credentials (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    person_id UUID NOT NULL,
    credential_type TEXT NOT NULL,
    external_reference TEXT NOT NULL,
    device_scope UUID REFERENCES presence_devices(id),
    enabled BOOLEAN NOT NULL DEFAULT true,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_presence_credentials_reference ON presence_credentials(external_reference);

CREATE TABLE IF NOT EXISTS presence_events (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    device_id UUID NOT NULL REFERENCES presence_devices(id),
    event_type TEXT NOT NULL,
    method TEXT NOT NULL,
    timestamp TIMESTAMPTZ NOT NULL,
    credential_reference TEXT,
    raw_metadata JSONB NOT NULL DEFAULT '{}',
    created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_presence_events_device_time ON presence_events(device_id, timestamp DESC);

CREATE TABLE IF NOT EXISTS physical_presence (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    person_id UUID NOT NULL,
    device_id UUID NOT NULL REFERENCES presence_devices(id),
    location_id UUID,
    timestamp TIMESTAMPTZ NOT NULL,
    method TEXT NOT NULL,
    confidence REAL NOT NULL,
    evidence_event_id UUID NOT NULL REFERENCES presence_events(id),
    decision TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_physical_presence_person_time ON physical_presence(person_id, timestamp DESC);
