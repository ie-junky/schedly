-- Add is_recurring column to availability_rules table

ALTER TABLE availability_rules ADD COLUMN is_recurring INTEGER DEFAULT 1 NOT NULL;
