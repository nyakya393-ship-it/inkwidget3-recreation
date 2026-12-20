ALTER TABLE auth_sessions ADD COLUMN coral_access_token_ciphertext TEXT;
ALTER TABLE auth_sessions ADD COLUMN coral_expires_at INTEGER;
ALTER TABLE auth_sessions ADD COLUMN coral_user_id TEXT;
ALTER TABLE auth_sessions ADD COLUMN nintendo_user_id TEXT;
