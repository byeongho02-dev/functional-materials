-- Add provenance without activating or changing any existing review accounts.
ALTER TABLE exam_users ADD COLUMN self_registered_at INTEGER;
