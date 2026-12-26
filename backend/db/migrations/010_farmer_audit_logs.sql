-- Migration 010: Farmer Profile Audit Logs
-- Tracks every farmer profile edit (never touches financial/payment records).

BEGIN;

CREATE TABLE IF NOT EXISTS farmer_audit_logs (
    id SERIAL PRIMARY KEY,
    farmer_id INT NOT NULL REFERENCES farmers(id) ON DELETE CASCADE,
    updated_fields TEXT[] NOT NULL,
    previous_values JSONB NOT NULL,
    new_values JSONB NOT NULL,
    updated_by INT REFERENCES users(id) ON DELETE SET NULL,
    created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX IF NOT EXISTS idx_farmer_audit_logs_farmer_id ON farmer_audit_logs(farmer_id);

COMMIT;
