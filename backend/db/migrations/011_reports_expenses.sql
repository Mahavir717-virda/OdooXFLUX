-- Migration 011: Reports, Analytics & Operational Expenses Support
-- Idempotent: safe to run multiple times on existing databases.

BEGIN;

-- 1. Operational expenses table for non-fuel/non-maintenance/non-wage expenses (e.g. spare parts, insurance, storage, permits, misc)
CREATE TABLE IF NOT EXISTS operational_expenses (
    id SERIAL PRIMARY KEY,
    category VARCHAR(40) NOT NULL
        CHECK (category IN ('diesel', 'maintenance', 'spare_parts', 'operator_wages', 'emi', 'other')),
    amount DECIMAL(12,2) NOT NULL CHECK (amount > 0),
    expense_date DATE NOT NULL DEFAULT CURRENT_DATE,
    equipment_id INT REFERENCES equipment(id) ON DELETE SET NULL,
    description TEXT NOT NULL,
    attachment_url TEXT,
    recorded_by INT REFERENCES users(id) ON DELETE SET NULL,
    created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX IF NOT EXISTS idx_operational_expenses_date ON operational_expenses(expense_date);
CREATE INDEX IF NOT EXISTS idx_operational_expenses_category ON operational_expenses(category);
CREATE INDEX IF NOT EXISTS idx_operational_expenses_equipment_id ON operational_expenses(equipment_id);

-- 2. Add configurable hourly_wage to operators (for verified wage calculations)
ALTER TABLE operators
    ADD COLUMN IF NOT EXISTS hourly_wage DECIMAL(10,2) NOT NULL DEFAULT 150.00
        CHECK (hourly_wage >= 0);

-- 3. Add amount_received to subsidy_claims (so expected vs received vs remaining is tracked without counting as revenue)
ALTER TABLE subsidy_claims
    ADD COLUMN IF NOT EXISTS amount_received DECIMAL(12,2) NOT NULL DEFAULT 0
        CHECK (amount_received >= 0);

-- 4. Helpful reporting indexes on existing tables
CREATE INDEX IF NOT EXISTS idx_fuel_logs_date ON fuel_logs(date);
CREATE INDEX IF NOT EXISTS idx_maintenance_date ON maintenance(maintenance_date);
CREATE INDEX IF NOT EXISTS idx_operator_payments_date ON operator_payments(payment_date);
CREATE INDEX IF NOT EXISTS idx_work_logs_completed_at ON work_logs(completed_at);

COMMIT;
