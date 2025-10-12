-- Schedly Database Schema for Cloudflare D1
-- Multi-tenant scheduling platform with integrations

-- ============================================
-- Core Tables
-- ============================================

-- Users table (both providers and clients)
CREATE TABLE IF NOT EXISTS users (
  id TEXT PRIMARY KEY,
  email TEXT UNIQUE NOT NULL,
  password_hash TEXT,
  first_name TEXT,
  last_name TEXT,
  phone TEXT,
  timezone TEXT DEFAULT 'UTC' NOT NULL,
  locale TEXT DEFAULT 'en' NOT NULL,
  role TEXT CHECK(role IN ('super_admin', 'provider', 'client')) DEFAULT 'client' NOT NULL,
  email_verified INTEGER DEFAULT 0 NOT NULL,
  created_at TEXT DEFAULT (datetime('now')) NOT NULL,
  updated_at TEXT DEFAULT (datetime('now')) NOT NULL
);

CREATE INDEX idx_users_email ON users(email);
CREATE INDEX idx_users_role ON users(role);

-- Providers table (calendar owners)
CREATE TABLE IF NOT EXISTS providers (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL,
  display_name TEXT NOT NULL,
  bio TEXT,
  avatar_url TEXT,
  is_active INTEGER DEFAULT 1 NOT NULL,

  -- Stripe Connect Integration
  stripe_account_id TEXT,
  stripe_onboarding_completed INTEGER DEFAULT 0 NOT NULL,
  stripe_charges_enabled INTEGER DEFAULT 0 NOT NULL,
  stripe_payouts_enabled INTEGER DEFAULT 0 NOT NULL,

  -- Zoom Integration
  zoom_enabled INTEGER DEFAULT 0 NOT NULL,
  zoom_access_token TEXT,
  zoom_refresh_token TEXT,
  zoom_token_expires_at TEXT,
  zoom_user_id TEXT,
  zoom_auto_recording TEXT CHECK(zoom_auto_recording IN ('none', 'local', 'cloud')),
  zoom_waiting_room INTEGER DEFAULT 1,

  -- Microsoft Teams Integration
  teams_enabled INTEGER DEFAULT 0 NOT NULL,
  teams_access_token TEXT,
  teams_refresh_token TEXT,
  teams_token_expires_at TEXT,
  teams_tenant_id TEXT,
  teams_user_id TEXT,

  -- Sage/Knyt.io Integration
  sage_enabled INTEGER DEFAULT 0 NOT NULL,
  sage_knyt_api_key TEXT,
  sage_company_id TEXT,
  sage_auto_sync_invoices INTEGER DEFAULT 0 NOT NULL,
  sage_auto_sync_payments INTEGER DEFAULT 0 NOT NULL,

  -- General settings (JSON)
  settings TEXT DEFAULT '{}' NOT NULL,

  created_at TEXT DEFAULT (datetime('now')) NOT NULL,
  updated_at TEXT DEFAULT (datetime('now')) NOT NULL,

  FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
);

CREATE INDEX idx_providers_user_id ON providers(user_id);
CREATE INDEX idx_providers_is_active ON providers(is_active);
CREATE UNIQUE INDEX idx_providers_stripe_account ON providers(stripe_account_id) WHERE stripe_account_id IS NOT NULL;
CREATE INDEX idx_providers_zoom_user ON providers(zoom_user_id) WHERE zoom_user_id IS NOT NULL;
CREATE INDEX idx_providers_teams_user ON providers(teams_user_id) WHERE teams_user_id IS NOT NULL;

-- Services table (global service templates)
CREATE TABLE IF NOT EXISTS services (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  description TEXT,
  duration_minutes INTEGER NOT NULL,
  price INTEGER DEFAULT 0 NOT NULL,
  currency TEXT DEFAULT 'USD' NOT NULL,
  requires_payment INTEGER DEFAULT 0 NOT NULL,
  max_advance_days INTEGER DEFAULT 60 NOT NULL,
  min_advance_hours INTEGER DEFAULT 24 NOT NULL,
  cancellation_hours INTEGER DEFAULT 24 NOT NULL,
  buffer_before_minutes INTEGER DEFAULT 0 NOT NULL,
  buffer_after_minutes INTEGER DEFAULT 0 NOT NULL,
  is_active INTEGER DEFAULT 1 NOT NULL,
  created_at TEXT DEFAULT (datetime('now')) NOT NULL,
  updated_at TEXT DEFAULT (datetime('now')) NOT NULL
);

CREATE INDEX idx_services_is_active ON services(is_active);

-- Provider Services (providers can customize global services)
CREATE TABLE IF NOT EXISTS provider_services (
  id TEXT PRIMARY KEY,
  provider_id TEXT NOT NULL,
  service_id TEXT NOT NULL,
  custom_price INTEGER,
  custom_duration INTEGER,
  is_active INTEGER DEFAULT 1 NOT NULL,
  created_at TEXT DEFAULT (datetime('now')) NOT NULL,
  updated_at TEXT DEFAULT (datetime('now')) NOT NULL,

  FOREIGN KEY (provider_id) REFERENCES providers(id) ON DELETE CASCADE,
  FOREIGN KEY (service_id) REFERENCES services(id) ON DELETE CASCADE,
  UNIQUE(provider_id, service_id)
);

CREATE INDEX idx_provider_services_provider ON provider_services(provider_id);
CREATE INDEX idx_provider_services_service ON provider_services(service_id);

-- Availability Rules (when providers are available)
CREATE TABLE IF NOT EXISTS availability_rules (
  id TEXT PRIMARY KEY,
  provider_id TEXT NOT NULL,
  day_of_week INTEGER CHECK(day_of_week >= 0 AND day_of_week <= 6) NOT NULL,
  start_time TEXT NOT NULL,
  end_time TEXT NOT NULL,
  is_active INTEGER DEFAULT 1 NOT NULL,
  created_at TEXT DEFAULT (datetime('now')) NOT NULL,
  updated_at TEXT DEFAULT (datetime('now')) NOT NULL,

  FOREIGN KEY (provider_id) REFERENCES providers(id) ON DELETE CASCADE
);

CREATE INDEX idx_availability_rules_provider ON availability_rules(provider_id);
CREATE INDEX idx_availability_rules_day ON availability_rules(day_of_week);

-- Availability Exceptions (holidays, time off, etc.)
CREATE TABLE IF NOT EXISTS availability_exceptions (
  id TEXT PRIMARY KEY,
  provider_id TEXT NOT NULL,
  exception_date TEXT NOT NULL,
  start_time TEXT,
  end_time TEXT,
  reason TEXT,
  is_recurring INTEGER DEFAULT 0 NOT NULL,
  created_at TEXT DEFAULT (datetime('now')) NOT NULL,

  FOREIGN KEY (provider_id) REFERENCES providers(id) ON DELETE CASCADE
);

CREATE INDEX idx_availability_exceptions_provider ON availability_exceptions(provider_id);
CREATE INDEX idx_availability_exceptions_date ON availability_exceptions(exception_date);

-- Appointments table
CREATE TABLE IF NOT EXISTS appointments (
  id TEXT PRIMARY KEY,
  provider_id TEXT NOT NULL,
  client_id TEXT NOT NULL,
  service_id TEXT NOT NULL,

  status TEXT CHECK(status IN ('SCHEDULED', 'CONFIRMED', 'CANCELLED', 'COMPLETED', 'NO_SHOW')) DEFAULT 'SCHEDULED' NOT NULL,

  start_time TEXT NOT NULL,
  end_time TEXT NOT NULL,
  timezone TEXT DEFAULT 'UTC' NOT NULL,

  notes TEXT,
  internal_notes TEXT,

  -- Meeting details
  meeting_type TEXT CHECK(meeting_type IN ('in-person', 'zoom', 'teams', 'phone')) DEFAULT 'in-person',
  meeting_url TEXT,
  meeting_id TEXT,
  meeting_password TEXT,
  zoom_meeting_data TEXT,
  teams_meeting_data TEXT,

  -- Cancellation tracking
  cancellation_reason TEXT,
  cancelled_at TEXT,
  cancelled_by TEXT,

  -- Optimistic locking
  version INTEGER DEFAULT 1 NOT NULL,

  created_at TEXT DEFAULT (datetime('now')) NOT NULL,
  updated_at TEXT DEFAULT (datetime('now')) NOT NULL,

  FOREIGN KEY (provider_id) REFERENCES providers(id) ON DELETE CASCADE,
  FOREIGN KEY (client_id) REFERENCES users(id) ON DELETE CASCADE,
  FOREIGN KEY (service_id) REFERENCES services(id) ON DELETE RESTRICT
);

CREATE INDEX idx_appointments_provider ON appointments(provider_id);
CREATE INDEX idx_appointments_client ON appointments(client_id);
CREATE INDEX idx_appointments_service ON appointments(service_id);
CREATE INDEX idx_appointments_status ON appointments(status);
CREATE INDEX idx_appointments_start_time ON appointments(start_time);
CREATE INDEX idx_appointments_provider_time ON appointments(provider_id, start_time);

-- Payments table
CREATE TABLE IF NOT EXISTS payments (
  id TEXT PRIMARY KEY,
  appointment_id TEXT NOT NULL,

  amount INTEGER NOT NULL,
  currency TEXT DEFAULT 'USD' NOT NULL,
  status TEXT CHECK(status IN ('PENDING', 'PROCESSING', 'COMPLETED', 'FAILED', 'REFUNDED', 'CANCELLED')) DEFAULT 'PENDING' NOT NULL,

  -- Stripe details
  stripe_payment_intent_id TEXT UNIQUE,
  stripe_customer_id TEXT,
  stripe_charge_id TEXT,

  -- Refund tracking
  refund_amount INTEGER,
  refund_reason TEXT,
  refunded_at TEXT,

  -- Sage/Knyt.io sync
  sage_invoice_id TEXT,
  sage_synced_at TEXT,
  sage_sync_status TEXT CHECK(sage_sync_status IN ('pending', 'synced', 'failed')),
  sage_sync_error TEXT,

  -- Additional metadata (JSON)
  metadata TEXT DEFAULT '{}',

  created_at TEXT DEFAULT (datetime('now')) NOT NULL,
  updated_at TEXT DEFAULT (datetime('now')) NOT NULL,

  FOREIGN KEY (appointment_id) REFERENCES appointments(id) ON DELETE CASCADE
);

CREATE INDEX idx_payments_appointment ON payments(appointment_id);
CREATE INDEX idx_payments_status ON payments(status);
CREATE INDEX idx_payments_stripe_intent ON payments(stripe_payment_intent_id) WHERE stripe_payment_intent_id IS NOT NULL;
CREATE INDEX idx_payments_sage_status ON payments(sage_sync_status) WHERE sage_sync_status IS NOT NULL;

-- Notifications table
CREATE TABLE IF NOT EXISTS notifications (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL,
  appointment_id TEXT,

  type TEXT CHECK(type IN ('email', 'sms', 'push')) NOT NULL,
  subject TEXT,
  content TEXT NOT NULL,
  status TEXT CHECK(status IN ('pending', 'sent', 'failed', 'cancelled')) DEFAULT 'pending' NOT NULL,

  sent_at TEXT,
  error_message TEXT,
  retry_count INTEGER DEFAULT 0 NOT NULL,
  scheduled_for TEXT,

  created_at TEXT DEFAULT (datetime('now')) NOT NULL,

  FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
  FOREIGN KEY (appointment_id) REFERENCES appointments(id) ON DELETE SET NULL
);

CREATE INDEX idx_notifications_user ON notifications(user_id);
CREATE INDEX idx_notifications_appointment ON notifications(appointment_id);
CREATE INDEX idx_notifications_status ON notifications(status);
CREATE INDEX idx_notifications_scheduled ON notifications(scheduled_for) WHERE scheduled_for IS NOT NULL;

-- Sessions table (for JWT refresh tokens)
CREATE TABLE IF NOT EXISTS sessions (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL,
  refresh_token TEXT UNIQUE NOT NULL,
  expires_at TEXT NOT NULL,
  ip_address TEXT,
  user_agent TEXT,
  created_at TEXT DEFAULT (datetime('now')) NOT NULL,

  FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
);

CREATE INDEX idx_sessions_user ON sessions(user_id);
CREATE INDEX idx_sessions_refresh_token ON sessions(refresh_token);
CREATE INDEX idx_sessions_expires ON sessions(expires_at);

-- ============================================
-- Integration Audit Tables
-- ============================================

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

CREATE INDEX idx_oauth_refreshes_provider ON oauth_token_refreshes(provider_id);
CREATE INDEX idx_oauth_refreshes_type ON oauth_token_refreshes(integration_type);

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

CREATE INDEX idx_sage_logs_payment ON sage_sync_logs(payment_id);
CREATE INDEX idx_sage_logs_provider ON sage_sync_logs(provider_id);
CREATE INDEX idx_sage_logs_action ON sage_sync_logs(action);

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

CREATE INDEX idx_meeting_logs_appointment ON meeting_creation_logs(appointment_id);
CREATE INDEX idx_meeting_logs_provider ON meeting_creation_logs(provider_id);
CREATE INDEX idx_meeting_logs_type ON meeting_creation_logs(meeting_type);

-- ============================================
-- Triggers for updated_at timestamps
-- ============================================

CREATE TRIGGER IF NOT EXISTS update_users_timestamp
AFTER UPDATE ON users
BEGIN
  UPDATE users SET updated_at = datetime('now') WHERE id = NEW.id;
END;

CREATE TRIGGER IF NOT EXISTS update_providers_timestamp
AFTER UPDATE ON providers
BEGIN
  UPDATE providers SET updated_at = datetime('now') WHERE id = NEW.id;
END;

CREATE TRIGGER IF NOT EXISTS update_services_timestamp
AFTER UPDATE ON services
BEGIN
  UPDATE services SET updated_at = datetime('now') WHERE id = NEW.id;
END;

CREATE TRIGGER IF NOT EXISTS update_provider_services_timestamp
AFTER UPDATE ON provider_services
BEGIN
  UPDATE provider_services SET updated_at = datetime('now') WHERE id = NEW.id;
END;

CREATE TRIGGER IF NOT EXISTS update_availability_rules_timestamp
AFTER UPDATE ON availability_rules
BEGIN
  UPDATE availability_rules SET updated_at = datetime('now') WHERE id = NEW.id;
END;

CREATE TRIGGER IF NOT EXISTS update_appointments_timestamp
AFTER UPDATE ON appointments
BEGIN
  UPDATE appointments SET updated_at = datetime('now') WHERE id = NEW.id;
END;

CREATE TRIGGER IF NOT EXISTS update_payments_timestamp
AFTER UPDATE ON payments
BEGIN
  UPDATE payments SET updated_at = datetime('now') WHERE id = NEW.id;
END;
