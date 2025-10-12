-- Migration 002: Add Integration Audit Tables

-- OAuth Token Refresh Log
CREATE TABLE IF NOT EXISTS oauth_token_refreshes (
  id TEXT PRIMARY KEY,
  provider_id TEXT NOT NULL,
  integration_type TEXT CHECK(integration_type IN ('zoom', 'teams', 'stripe')) NOT NULL,
  success INTEGER NOT NULL,
  error_message TEXT,
  created_at TEXT DEFAULT (datetime('now')) NOT NULL,

  FOREIGN KEY (provider_id) REFERENCES providers(id) ON DELETE CASCADE
);

CREATE INDEX IF NOT EXISTS idx_oauth_refreshes_provider ON oauth_token_refreshes(provider_id);
CREATE INDEX IF NOT EXISTS idx_oauth_refreshes_type ON oauth_token_refreshes(integration_type);

-- Sage Sync Log
CREATE TABLE IF NOT EXISTS sage_sync_logs (
  id TEXT PRIMARY KEY,
  payment_id TEXT NOT NULL,
  provider_id TEXT NOT NULL,
  action TEXT CHECK(action IN ('create_invoice', 'update_invoice', 'record_payment')) NOT NULL,
  success INTEGER NOT NULL,
  request_payload TEXT,
  response_payload TEXT,
  error_message TEXT,
  created_at TEXT DEFAULT (datetime('now')) NOT NULL,

  FOREIGN KEY (payment_id) REFERENCES payments(id) ON DELETE CASCADE,
  FOREIGN KEY (provider_id) REFERENCES providers(id) ON DELETE CASCADE
);

CREATE INDEX IF NOT EXISTS idx_sage_logs_payment ON sage_sync_logs(payment_id);
CREATE INDEX IF NOT EXISTS idx_sage_logs_provider ON sage_sync_logs(provider_id);
CREATE INDEX IF NOT EXISTS idx_sage_logs_action ON sage_sync_logs(action);

-- Meeting Creation Log
CREATE TABLE IF NOT EXISTS meeting_creation_logs (
  id TEXT PRIMARY KEY,
  appointment_id TEXT NOT NULL,
  provider_id TEXT NOT NULL,
  meeting_type TEXT CHECK(meeting_type IN ('zoom', 'teams')) NOT NULL,
  success INTEGER NOT NULL,
  meeting_id TEXT,
  error_message TEXT,
  created_at TEXT DEFAULT (datetime('now')) NOT NULL,

  FOREIGN KEY (appointment_id) REFERENCES appointments(id) ON DELETE CASCADE,
  FOREIGN KEY (provider_id) REFERENCES providers(id) ON DELETE CASCADE
);

CREATE INDEX IF NOT EXISTS idx_meeting_logs_appointment ON meeting_creation_logs(appointment_id);
CREATE INDEX IF NOT EXISTS idx_meeting_logs_provider ON meeting_creation_logs(provider_id);
CREATE INDEX IF NOT EXISTS idx_meeting_logs_type ON meeting_creation_logs(meeting_type);
