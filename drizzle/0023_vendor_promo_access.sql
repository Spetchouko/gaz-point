-- Migration 0023: Vendor Promotional Access
-- Allows admins to grant temporary free access to vendor dashboards

CREATE TABLE IF NOT EXISTS vendor_promo_access (
    id TEXT PRIMARY KEY,
    vendor_id TEXT NOT NULL REFERENCES "user"(id) ON DELETE CASCADE,
    granted_by TEXT NOT NULL REFERENCES "user"(id) ON DELETE CASCADE,
    revoked_by TEXT REFERENCES "user"(id) ON DELETE SET NULL,
    status TEXT DEFAULT 'active' NOT NULL, -- 'active' | 'revoked' | 'expired'
    period_start TIMESTAMP NOT NULL,
    period_end TIMESTAMP NOT NULL,
    duration_days INTEGER DEFAULT 30 NOT NULL,
    reason TEXT,
    created_at TIMESTAMP DEFAULT NOW() NOT NULL,
    updated_at TIMESTAMP DEFAULT NOW() NOT NULL,
    revoked_at TIMESTAMP
);

-- Indexes for vendor_promo_access
CREATE INDEX IF NOT EXISTS vendor_promo_access_vendor_id_idx ON vendor_promo_access(vendor_id);
CREATE INDEX IF NOT EXISTS vendor_promo_access_status_idx ON vendor_promo_access(status);
CREATE INDEX IF NOT EXISTS vendor_promo_access_period_end_idx ON vendor_promo_access(period_end);

-- Trigger for updated_at on vendor_promo_access
CREATE OR REPLACE FUNCTION update_vendor_promo_access_updated_at()
RETURNS TRIGGER AS $$
BEGIN
    NEW.updated_at = NOW();
    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS trigger_vendor_promo_access_updated_at ON vendor_promo_access;
CREATE TRIGGER trigger_vendor_promo_access_updated_at
    BEFORE UPDATE ON vendor_promo_access
    FOR EACH ROW
    EXECUTE FUNCTION update_vendor_promo_access_updated_at();