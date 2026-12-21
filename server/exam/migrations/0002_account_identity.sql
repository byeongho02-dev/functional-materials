ALTER TABLE exam_users ADD COLUMN password_expires_at INTEGER;
--> statement-breakpoint
ALTER TABLE exam_users ADD COLUMN is_active INTEGER NOT NULL DEFAULT 1;
--> statement-breakpoint
CREATE UNIQUE INDEX exam_login_id_case_insensitive ON exam_users(login_id COLLATE NOCASE);
--> statement-breakpoint
ALTER TABLE exam_sessions ADD COLUMN admin_verified_at INTEGER;
--> statement-breakpoint
ALTER TABLE exam_attempts ADD COLUMN participant_json TEXT;
--> statement-breakpoint
ALTER TABLE exam_attempts ADD COLUMN identity_confirmed_at INTEGER;
--> statement-breakpoint
CREATE TABLE exam_admin_mfa (
 user_id TEXT PRIMARY KEY REFERENCES exam_users(id),
 secret_cipher TEXT,
 pending_cipher TEXT,
 pending_created_at INTEGER,
 enabled_at INTEGER,
 last_counter INTEGER,
 recovery_hashes_json TEXT NOT NULL DEFAULT '[]'
);
--> statement-breakpoint
DELETE FROM exam_sessions WHERE auth_method='roster';
