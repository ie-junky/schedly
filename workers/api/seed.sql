-- Seed data for Schedly
-- Test providers and services for development

-- Create test users
INSERT INTO users (id, email, password_hash, first_name, last_name, phone, timezone, role, email_verified) VALUES
('user-test-1', 'jane.smith@example.com', '$2a$10$example.hash.for.password123', 'Jane', 'Smith', '+1-555-0101', 'America/New_York', 'provider', 1),
('user-test-2', 'john.doe@example.com', '$2a$10$example.hash.for.password456', 'John', 'Doe', '+1-555-0102', 'America/Los_Angeles', 'provider', 1),
('user-test-client', 'client@example.com', '$2a$10$example.hash.for.password789', 'Test', 'Client', '+1-555-0103', 'America/Chicago', 'client', 1);

-- Create test providers
INSERT INTO providers (id, user_id, display_name, bio, is_active) VALUES
('provider-test-1', 'user-test-1', 'Dr. Jane Smith', 'Board-certified therapist specializing in cognitive behavioral therapy with 10+ years of experience.', 1),
('provider-test-2', 'user-test-2', 'John Doe - Career Coach', 'Executive career coach helping professionals reach their next level.', 1);

-- Create global service templates
INSERT INTO services (id, name, description, duration_minutes, price, currency, requires_payment, max_advance_days, min_advance_hours, cancellation_hours) VALUES
('service-consult-30', '30-Minute Consultation', 'Quick consultation session', 30, 5000, 'USD', 1, 30, 24, 24),
('service-session-60', '1-Hour Session', 'Standard 60-minute session', 60, 10000, 'USD', 1, 60, 48, 48),
('service-session-90', '90-Minute Deep Dive', 'Extended 90-minute session for complex topics', 90, 15000, 'USD', 1, 60, 48, 48),
('service-coaching-45', '45-Minute Coaching Session', 'Focused career coaching session', 45, 7500, 'USD', 1, 30, 24, 24);

-- Assign services to providers
INSERT INTO provider_services (id, provider_id, service_id, is_active) VALUES
('ps-1', 'provider-test-1', 'service-consult-30', 1),
('ps-2', 'provider-test-1', 'service-session-60', 1),
('ps-3', 'provider-test-1', 'service-session-90', 1),
('ps-4', 'provider-test-2', 'service-coaching-45', 1),
('ps-5', 'provider-test-2', 'service-session-60', 1);

-- Set up availability for Dr. Jane Smith (Monday - Friday, 9am-5pm ET)
INSERT INTO availability_rules (id, provider_id, day_of_week, start_time, end_time, is_active) VALUES
('avail-1-mon', 'provider-test-1', 1, '09:00', '17:00', 1),
('avail-1-tue', 'provider-test-1', 2, '09:00', '17:00', 1),
('avail-1-wed', 'provider-test-1', 3, '09:00', '17:00', 1),
('avail-1-thu', 'provider-test-1', 4, '09:00', '17:00', 1),
('avail-1-fri', 'provider-test-1', 5, '09:00', '17:00', 1);

-- Set up availability for John Doe (Tuesday - Thursday, 10am-6pm PT)
INSERT INTO availability_rules (id, provider_id, day_of_week, start_time, end_time, is_active) VALUES
('avail-2-tue', 'provider-test-2', 2, '10:00', '18:00', 1),
('avail-2-wed', 'provider-test-2', 3, '10:00', '18:00', 1),
('avail-2-thu', 'provider-test-2', 4, '10:00', '18:00', 1);
