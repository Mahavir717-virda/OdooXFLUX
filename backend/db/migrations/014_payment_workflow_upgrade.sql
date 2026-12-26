-- Migration 014: Upgrade payments table for Admin–Operator–Farmer workflow
-- Preserves all historical verified payment records with zero data loss.

ALTER TABLE payments
  ADD COLUMN IF NOT EXISTS collected_by_role VARCHAR(20) NOT NULL DEFAULT 'admin',
  ADD COLUMN IF NOT EXISTS source VARCHAR(20) NOT NULL DEFAULT 'admin',
  ADD COLUMN IF NOT EXISTS operator_id INTEGER REFERENCES operators(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS job_id INTEGER REFERENCES work_logs(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS rejection_reason TEXT,
  ADD COLUMN IF NOT EXISTS rejected_by INTEGER REFERENCES users(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS rejected_at TIMESTAMP;

-- Safely widen verification_status check constraint if one exists
DO $$
DECLARE
  cname text;
BEGIN
  FOR cname IN
    SELECT conname
    FROM pg_constraint
    WHERE conrelid = 'payments'::regclass
      AND contype = 'c'
      AND pg_get_constraintdef(oid) ILIKE '%verification_status%'
  LOOP
    EXECUTE format('ALTER TABLE payments DROP CONSTRAINT %I', cname);
  END LOOP;
END $$;

ALTER TABLE payments
  ADD CONSTRAINT payments_verification_status_check
  CHECK (verification_status IN ('pending_verification', 'verified', 'rejected', 'reversed'));

CREATE INDEX IF NOT EXISTS idx_payments_operator_id ON payments(operator_id);
CREATE INDEX IF NOT EXISTS idx_payments_source ON payments(source);
CREATE INDEX IF NOT EXISTS idx_payments_verification_status ON payments(verification_status);
