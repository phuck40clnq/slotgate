-- An API key belongs to one tenant (ADR-0015), which its student tickets name. A key made before this names none, and
-- no operation has accepted a key yet, so each such key is revoked under the nil UUID, which no tenant has.
ALTER TABLE api_keys ADD COLUMN tenant_id UUID;

UPDATE api_keys
SET tenant_id = '00000000-0000-0000-0000-000000000000',
    revoked_at = COALESCE(revoked_at, GREATEST(created_at, now()));

ALTER TABLE api_keys ALTER COLUMN tenant_id SET NOT NULL;
ALTER TABLE api_keys ADD CONSTRAINT api_keys_active_key_has_a_tenant CHECK (
    revoked_at IS NOT NULL OR tenant_id <> '00000000-0000-0000-0000-000000000000'
);
