-- Add provider_id to services table to support provider-owned services
-- NULL provider_id = global template, non-NULL = provider-owned service

ALTER TABLE services ADD COLUMN provider_id TEXT REFERENCES providers(id) ON DELETE CASCADE;

CREATE INDEX idx_services_provider ON services(provider_id) WHERE provider_id IS NOT NULL;
