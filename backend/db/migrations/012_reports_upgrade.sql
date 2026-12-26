-- Migration 012: Reports & Analytics Precision Upgrade
-- Idempotent: safe to run multiple times on existing databases.

BEGIN;

-- 1. Enrich operational_expenses with payment method & notes
ALTER TABLE operational_expenses
    ADD COLUMN IF NOT EXISTS payment_method VARCHAR(20) DEFAULT 'cash',
    ADD COLUMN IF NOT EXISTS notes TEXT;

-- 2. Enrich subsidy_claims for full application tracking
ALTER TABLE subsidy_claims
    ADD COLUMN IF NOT EXISTS application_reference VARCHAR(100),
    ADD COLUMN IF NOT EXISTS approved_amount DECIMAL(12,2) NOT NULL DEFAULT 0 CHECK (approved_amount >= 0);

-- Allow all 7 lifecycle statuses plus legacy values
DO $$
DECLARE
    con_name text;
BEGIN
    SELECT c.conname INTO con_name
    FROM pg_constraint c
    JOIN pg_class t ON t.oid = c.conrelid
    WHERE t.relname = 'subsidy_claims'
      AND c.contype = 'c'
      AND pg_get_constraintdef(c.oid) LIKE '%status%';

    IF con_name IS NOT NULL THEN
        EXECUTE format('ALTER TABLE subsidy_claims DROP CONSTRAINT %I', con_name);
    END IF;
END $$;

ALTER TABLE subsidy_claims
    ADD CONSTRAINT subsidy_claims_status_check
    CHECK (status IN (
        'draft', 'not_applied', 'submitted', 'applied',
        'under_review', 'approved', 'rejected',
        'partially_received', 'disbursed', 'received'
    ));

-- 3. Optional loan tracking fields on tractor_emis
ALTER TABLE tractor_emis
    ADD COLUMN IF NOT EXISTS loan_reference VARCHAR(100),
    ADD COLUMN IF NOT EXISTS original_loan_amount DECIMAL(12,2),
    ADD COLUMN IF NOT EXISTS total_installments INT,
    ADD COLUMN IF NOT EXISTS principal_amount DECIMAL(12,2),
    ADD COLUMN IF NOT EXISTS interest_amount DECIMAL(12,2);

COMMIT;
