-- The API keys of school servers, kept as SHA-256 hashes only; the whole key is shown once, when created. See ADR-0012.
CREATE TABLE api_keys (
    id          UUID PRIMARY KEY,
    environment TEXT NOT NULL,
    key_hash    TEXT NOT NULL,
    key_prefix  TEXT NOT NULL,
    created_at  TIMESTAMPTZ NOT NULL,
    revoked_at  TIMESTAMPTZ,
    CONSTRAINT api_keys_environment_is_known CHECK (environment IN ('SANDBOX', 'LIVE')),
    CONSTRAINT api_keys_key_hash_is_sha256_hex CHECK (key_hash ~ '^[0-9a-f]{64}$'),
    CONSTRAINT api_keys_key_prefix_matches_environment CHECK (
        (environment = 'SANDBOX' AND key_prefix ~ '^sg_sandbox_[A-Za-z0-9_-]{6}$')
        OR (environment = 'LIVE' AND key_prefix ~ '^sg_live_[A-Za-z0-9_-]{6}$')
    ),
    CONSTRAINT api_keys_revoked_after_created CHECK (revoked_at IS NULL OR revoked_at >= created_at),
    CONSTRAINT api_keys_key_hash_is_unique UNIQUE (key_hash)
);
