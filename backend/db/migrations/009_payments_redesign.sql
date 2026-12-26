-- Migration 009: Production Payments Module Redesign
-- Idempotent: safe to run multiple times on existing databases.

BEGIN;

-- 1. Extend payments table for manual UPI verification, audit trail, idempotency, and safe reversals
ALTER TABLE payments
    ADD COLUMN IF NOT EXISTS receipt_number VARCHAR(32) UNIQUE,
    ADD COLUMN IF NOT EXISTS recorded_by INT REFERENCES users(id) ON DELETE SET NULL,
    ADD COLUMN IF NOT EXISTS notes TEXT,
    ADD COLUMN IF NOT EXISTS proof_url TEXT,
    ADD COLUMN IF NOT EXISTS verification_status VARCHAR(25) NOT NULL DEFAULT 'verified',
    ADD COLUMN IF NOT EXISTS verified_by INT REFERENCES users(id) ON DELETE SET NULL,
    ADD COLUMN IF NOT EXISTS verified_at TIMESTAMP,
    ADD COLUMN IF NOT EXISTS idempotency_key VARCHAR(120) UNIQUE,
    ADD COLUMN IF NOT EXISTS is_reversed BOOLEAN NOT NULL DEFAULT FALSE,
    ADD COLUMN IF NOT EXISTS reversal_reason TEXT,
    ADD COLUMN IF NOT EXISTS reversed_by INT REFERENCES users(id) ON DELETE SET NULL,
    ADD COLUMN IF NOT EXISTS reversed_at TIMESTAMP,
    ADD COLUMN IF NOT EXISTS updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP;

-- Backfill receipt_number for existing rows
UPDATE payments
SET receipt_number = 'RCP-' || TO_CHAR(COALESCE(payment_date, CURRENT_TIMESTAMP), 'YYYY') || '-' || LPAD(id::text, 4, '0')
WHERE receipt_number IS NULL;

-- Ensure UPI payments default accurately when constraint is applied
DO $$
DECLARE
    con_name text;
BEGIN
    SELECT c.conname INTO con_name
    FROM pg_constraint c
    JOIN pg_class t ON t.oid = c.conrelid
    WHERE t.relname = 'payments'
      AND c.contype = 'c'
      AND pg_get_constraintdef(c.oid) LIKE '%verification_status%';

    IF con_name IS NOT NULL THEN
        EXECUTE format('ALTER TABLE payments DROP CONSTRAINT %I', con_name);
    END IF;
END $$;

ALTER TABLE payments
    ADD CONSTRAINT payments_verification_status_check
    CHECK (verification_status IN ('verified', 'pending_verification', 'reversed'));

CREATE INDEX IF NOT EXISTS idx_payments_invoice_id ON payments(invoice_id);
CREATE INDEX IF NOT EXISTS idx_payments_payment_date ON payments(payment_date);
CREATE INDEX IF NOT EXISTS idx_payments_verification_status ON payments(verification_status);
CREATE INDEX IF NOT EXISTS idx_payments_is_reversed ON payments(is_reversed);

-- 2. Payment Reminders History Table
CREATE TABLE IF NOT EXISTS payment_reminders (
    id SERIAL PRIMARY KEY,
    invoice_id INT NOT NULL REFERENCES invoices(id) ON DELETE CASCADE,
    farmer_id INT NOT NULL REFERENCES farmers(id) ON DELETE CASCADE,
    channel VARCHAR(20) NOT NULL DEFAULT 'whatsapp'
        CHECK (channel IN ('whatsapp', 'sms', 'copy_share', 'manual')),
    delivery_status VARCHAR(25) NOT NULL DEFAULT 'sent'
        CHECK (delivery_status IN ('sent', 'delivered', 'skipped', 'failed', 'copied')),
    message_text TEXT,
    sent_by INT REFERENCES users(id) ON DELETE SET NULL,
    created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX IF NOT EXISTS idx_payment_reminders_invoice_id ON payment_reminders(invoice_id);
CREATE INDEX IF NOT EXISTS idx_payment_reminders_farmer_id ON payment_reminders(farmer_id);

-- 3. Add configurable reminder interval to business_settings
ALTER TABLE business_settings
    ADD COLUMN IF NOT EXISTS reminder_interval_days INT NOT NULL DEFAULT 7
        CHECK (reminder_interval_days >= 1 AND reminder_interval_days <= 90);

COMMIT;
