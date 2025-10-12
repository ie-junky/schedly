-- Migration 001: Add Integration Fields

-- Add Stripe Connect additional fields
ALTER TABLE providers ADD COLUMN stripe_charges_enabled INTEGER DEFAULT 0 NOT NULL;
ALTER TABLE providers ADD COLUMN stripe_payouts_enabled INTEGER DEFAULT 0 NOT NULL;

-- Add Zoom Integration fields
ALTER TABLE providers ADD COLUMN zoom_enabled INTEGER DEFAULT 0 NOT NULL;
ALTER TABLE providers ADD COLUMN zoom_access_token TEXT;
ALTER TABLE providers ADD COLUMN zoom_refresh_token TEXT;
ALTER TABLE providers ADD COLUMN zoom_token_expires_at TEXT;
ALTER TABLE providers ADD COLUMN zoom_user_id TEXT;
ALTER TABLE providers ADD COLUMN zoom_auto_recording TEXT CHECK(zoom_auto_recording IN ('none', 'local', 'cloud'));
ALTER TABLE providers ADD COLUMN zoom_waiting_room INTEGER DEFAULT 1;

-- Add Microsoft Teams Integration fields
ALTER TABLE providers ADD COLUMN teams_enabled INTEGER DEFAULT 0 NOT NULL;
ALTER TABLE providers ADD COLUMN teams_access_token TEXT;
ALTER TABLE providers ADD COLUMN teams_refresh_token TEXT;
ALTER TABLE providers ADD COLUMN teams_token_expires_at TEXT;
ALTER TABLE providers ADD COLUMN teams_tenant_id TEXT;
ALTER TABLE providers ADD COLUMN teams_user_id TEXT;

-- Add Sage/Knyt.io Integration fields
ALTER TABLE providers ADD COLUMN sage_enabled INTEGER DEFAULT 0 NOT NULL;
ALTER TABLE providers ADD COLUMN sage_knyt_api_key TEXT;
ALTER TABLE providers ADD COLUMN sage_company_id TEXT;
ALTER TABLE providers ADD COLUMN sage_auto_sync_invoices INTEGER DEFAULT 0 NOT NULL;
ALTER TABLE providers ADD COLUMN sage_auto_sync_payments INTEGER DEFAULT 0 NOT NULL;

-- Add indexes for integration fields
CREATE INDEX IF NOT EXISTS idx_providers_zoom_user ON providers(zoom_user_id) WHERE zoom_user_id IS NOT NULL;
CREATE INDEX IF NOT EXISTS idx_providers_teams_user ON providers(teams_user_id) WHERE teams_user_id IS NOT NULL;

-- Add meeting details to appointments table
ALTER TABLE appointments ADD COLUMN meeting_type TEXT CHECK(meeting_type IN ('in-person', 'zoom', 'teams', 'phone')) DEFAULT 'in-person';
ALTER TABLE appointments ADD COLUMN meeting_url TEXT;
ALTER TABLE appointments ADD COLUMN meeting_id TEXT;
ALTER TABLE appointments ADD COLUMN meeting_password TEXT;
ALTER TABLE appointments ADD COLUMN zoom_meeting_data TEXT;
ALTER TABLE appointments ADD COLUMN teams_meeting_data TEXT;

-- Add Sage sync fields to payments table
ALTER TABLE payments ADD COLUMN sage_invoice_id TEXT;
ALTER TABLE payments ADD COLUMN sage_synced_at TEXT;
ALTER TABLE payments ADD COLUMN sage_sync_status TEXT CHECK(sage_sync_status IN ('pending', 'synced', 'failed'));
ALTER TABLE payments ADD COLUMN sage_sync_error TEXT;

-- Create index for Sage sync status
CREATE INDEX IF NOT EXISTS idx_payments_sage_status ON payments(sage_sync_status) WHERE sage_sync_status IS NOT NULL;
