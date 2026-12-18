-- Limit per-tenant updates and bootstrap queries even for large portfolios.
CREATE INDEX IF NOT EXISTS records_by_tenant ON records(owner_id,tenant_id,collection);
