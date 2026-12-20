CREATE TABLE exam_google_identities (
 subject TEXT PRIMARY KEY,
 user_id TEXT NOT NULL UNIQUE REFERENCES exam_users(id),
 email TEXT NOT NULL,
 linked_at INTEGER NOT NULL,
 last_login_at INTEGER NOT NULL
);
--> statement-breakpoint
CREATE TABLE exam_google_challenges (
 binding_hash TEXT PRIMARY KEY,
 nonce_hash TEXT NOT NULL,
 expires_at INTEGER NOT NULL
);
--> statement-breakpoint
CREATE INDEX exam_google_challenge_expiry ON exam_google_challenges(expires_at);
--> statement-breakpoint
CREATE TABLE exam_google_settings (
 class_id TEXT PRIMARY KEY,
 google_client_id TEXT NOT NULL,
 updated_at INTEGER NOT NULL,
 updated_by TEXT NOT NULL REFERENCES exam_users(id)
);
