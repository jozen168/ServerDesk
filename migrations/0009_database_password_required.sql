-- Databases on loopback can use accounts without a password (for example
-- PostgreSQL trust or a local MySQL user with an empty password). Existing
-- profiles keep requiring the saved credential until the user opts out.
ALTER TABLE database_connections
ADD COLUMN credential_required INTEGER NOT NULL DEFAULT 1
CHECK (credential_required IN (0, 1));
