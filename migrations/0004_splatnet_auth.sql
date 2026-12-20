ALTER TABLE auth_sessions ADD COLUMN splatnet_bullet_token_ciphertext TEXT;
ALTER TABLE auth_sessions ADD COLUMN splatnet_expires_at INTEGER;
ALTER TABLE auth_sessions ADD COLUMN splatnet_version TEXT;
ALTER TABLE auth_sessions ADD COLUMN splatnet_language TEXT;
ALTER TABLE auth_sessions ADD COLUMN splatnet_country TEXT;
