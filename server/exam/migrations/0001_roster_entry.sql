ALTER TABLE exam_sessions ADD COLUMN auth_method TEXT NOT NULL DEFAULT 'password';
--> statement-breakpoint
ALTER TABLE exam_attempts ADD COLUMN access_session_hash TEXT;
--> statement-breakpoint
CREATE INDEX exam_roster_lookup ON exam_users(class_id,student_code,display_name) WHERE role='student';
--> statement-breakpoint
CREATE INDEX exam_attempt_session ON exam_attempts(user_id,access_session_hash);
