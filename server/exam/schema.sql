PRAGMA foreign_keys = ON;
--> statement-breakpoint
CREATE TABLE exam_users (
 id TEXT PRIMARY KEY, login_id TEXT NOT NULL UNIQUE, display_name TEXT NOT NULL,
 student_code TEXT NOT NULL DEFAULT '', class_id TEXT NOT NULL, role TEXT NOT NULL CHECK(role IN ('student','professor')),
 salt TEXT NOT NULL, password_hash TEXT NOT NULL, password_iterations INTEGER NOT NULL,
 allowance INTEGER NOT NULL DEFAULT 1, must_change INTEGER NOT NULL DEFAULT 0
);
--> statement-breakpoint
CREATE TABLE exam_sessions (
 token_hash TEXT PRIMARY KEY, user_id TEXT NOT NULL REFERENCES exam_users(id), expires_at INTEGER NOT NULL
);
--> statement-breakpoint
CREATE TABLE exam_banks (version TEXT PRIMARY KEY, bank_json TEXT NOT NULL, active INTEGER NOT NULL DEFAULT 0);
--> statement-breakpoint
CREATE UNIQUE INDEX exam_one_active_bank ON exam_banks(active) WHERE active=1;
--> statement-breakpoint
CREATE TABLE exam_attempts (
 id TEXT PRIMARY KEY, user_id TEXT NOT NULL REFERENCES exam_users(id), version TEXT NOT NULL,
 bank_json TEXT NOT NULL, answers_json TEXT NOT NULL DEFAULT '{}', revision INTEGER NOT NULL DEFAULT 0,
 status TEXT NOT NULL DEFAULT 'active' CHECK(status IN ('active','submitted','terminated')),
 reason TEXT, started_at INTEGER NOT NULL, closed_at INTEGER, departure_limit INTEGER NOT NULL DEFAULT 3,
 departure_count INTEGER NOT NULL DEFAULT 0
);
--> statement-breakpoint
CREATE UNIQUE INDEX exam_one_active_attempt ON exam_attempts(user_id) WHERE status='active';
--> statement-breakpoint
CREATE TABLE exam_departures (
 attempt_id TEXT NOT NULL REFERENCES exam_attempts(id), episode_id TEXT NOT NULL, kind TEXT NOT NULL,
 started_at INTEGER NOT NULL, returned_at INTEGER, PRIMARY KEY(attempt_id,episode_id)
);
--> statement-breakpoint
CREATE TABLE exam_audit (
 id TEXT PRIMARY KEY, actor_id TEXT NOT NULL REFERENCES exam_users(id), subject_id TEXT NOT NULL,
 action TEXT NOT NULL, created_at INTEGER NOT NULL
);
--> statement-breakpoint
CREATE TABLE exam_login_limits (key_hash TEXT PRIMARY KEY, failures INTEGER NOT NULL, reset_at INTEGER NOT NULL);
