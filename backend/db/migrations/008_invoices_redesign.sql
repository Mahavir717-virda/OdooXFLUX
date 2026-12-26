-- Migration 008: Production Invoices Module Redesign & Configurable Settings
-- Idempotent: safe to run multiple times on existing databases.

BEGIN;

-- 1. Sequence for unique invoice numbers (INV-YYYY-NNNN)
CREATE SEQUENCE IF NOT EXISTS invoice_number_seq START WITH 1 INCREMENT BY 1;

-- 2. Extend invoices table with rich billing metadata
ALTER TABLE invoices
    ADD COLUMN IF NOT EXISTS invoice_number VARCHAR(32) UNIQUE,
    ADD COLUMN IF NOT EXISTS subtotal_amount DECIMAL(12,2) NOT NULL DEFAULT 0,
    ADD COLUMN IF NOT EXISTS additional_charges DECIMAL(12,2) NOT NULL DEFAULT 0,
    ADD COLUMN IF NOT EXISTS deductions_amount DECIMAL(12,2) NOT NULL DEFAULT 0,
    ADD COLUMN IF NOT EXISTS deposit_applied DECIMAL(12,2) NOT NULL DEFAULT 0,
    ADD COLUMN IF NOT EXISTS service_description TEXT,
    ADD COLUMN IF NOT EXISTS notes TEXT,
    ADD COLUMN IF NOT EXISTS cancelled_reason TEXT,
    ADD COLUMN IF NOT EXISTS cancelled_by INT REFERENCES users(id) ON DELETE SET NULL,
    ADD COLUMN IF NOT EXISTS cancelled_at TIMESTAMP,
    ADD COLUMN IF NOT EXISTS finalized_at TIMESTAMP,
    ADD COLUMN IF NOT EXISTS updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP;

-- Backfill invoice_number for existing rows
UPDATE invoices
SET invoice_number = 'INV-' || TO_CHAR(COALESCE(invoice_date, CURRENT_DATE), 'YYYY') || '-' || LPAD(id::text, 4, '0')
WHERE invoice_number IS NULL;

-- Backfill subtotal_amount for existing rows
UPDATE invoices
SET subtotal_amount = total_amount
WHERE subtotal_amount = 0 AND total_amount > 0;

-- Advance sequence past max existing id so future generated numbers never collide
SELECT setval(
    'invoice_number_seq',
    GREATEST(COALESCE((SELECT MAX(id) FROM invoices), 0) + 1, 1),
    false
);

-- Update invoices status check constraint to support: draft, unpaid, partial, paid, overdue, cancelled
DO $$
DECLARE
    con_name text;
BEGIN
    SELECT c.conname INTO con_name
    FROM pg_constraint c
    JOIN pg_class t ON t.oid = c.conrelid
    WHERE t.relname = 'invoices'
      AND c.contype = 'c'
      AND pg_get_constraintdef(c.oid) LIKE '%status%';

    IF con_name IS NOT NULL THEN
        EXECUTE format('ALTER TABLE invoices DROP CONSTRAINT %I', con_name);
    END IF;
END $$;

ALTER TABLE invoices
    ADD CONSTRAINT invoices_status_check
    CHECK (status IN ('draft', 'unpaid', 'partial', 'paid', 'overdue', 'cancelled'));

-- Add helpful indexes for filtering & search
CREATE INDEX IF NOT EXISTS idx_invoices_invoice_number ON invoices(invoice_number);
CREATE INDEX IF NOT EXISTS idx_invoices_invoice_date ON invoices(invoice_date);
CREATE INDEX IF NOT EXISTS idx_invoices_due_date ON invoices(due_date);

-- Ensure line items table exists (matches migration 004)
CREATE TABLE IF NOT EXISTS invoice_line_items (
    id SERIAL PRIMARY KEY,
    invoice_id INT NOT NULL REFERENCES invoices(id) ON DELETE CASCADE,
    description TEXT NOT NULL,
    quantity DECIMAL(10,2) NOT NULL CHECK (quantity >= 0),
    unit VARCHAR(20) NOT NULL,
    unit_rate DECIMAL(10,2) NOT NULL CHECK (unit_rate >= 0),
    amount DECIMAL(12,2) NOT NULL CHECK (amount >= 0)
);
CREATE INDEX IF NOT EXISTS idx_invoice_line_items_invoice_id ON invoice_line_items(invoice_id);

-- 3. Invoice Audit Trail for cancellations, adjustments, finalizations, and payments
CREATE TABLE IF NOT EXISTS invoice_audit_logs (
    id SERIAL PRIMARY KEY,
    invoice_id INT NOT NULL REFERENCES invoices(id) ON DELETE CASCADE,
    action VARCHAR(40) NOT NULL
        CHECK (action IN (
            'created', 'auto_generated', 'draft_updated', 'finalized',
            'adjusted', 'cancelled', 'payment_recorded', 'reminder_sent'
        )),
    performed_by INT REFERENCES users(id) ON DELETE SET NULL,
    reason TEXT,
    old_total DECIMAL(12,2),
    new_total DECIMAL(12,2),
    details JSONB,
    created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX IF NOT EXISTS idx_invoice_audit_logs_invoice_id ON invoice_audit_logs(invoice_id);

-- 4. Configurable Business Settings & Default Rental Rates (singleton row id = 1)
CREATE TABLE IF NOT EXISTS business_settings (
    id INT PRIMARY KEY CHECK (id = 1),
    business_name VARCHAR(150) NOT NULL DEFAULT 'Dharti Agri Rentals',
    contact_phone VARCHAR(30) DEFAULT '',
    contact_email VARCHAR(150) DEFAULT '',
    office_address TEXT DEFAULT '',
    default_due_days INT NOT NULL DEFAULT 15 CHECK (default_due_days >= 0 AND default_due_days <= 365),
    gst_exempt_note TEXT NOT NULL DEFAULT 'GST is not charged: agricultural machine hire for farming services is GST-exempt.',
    payment_instructions TEXT NOT NULL DEFAULT 'Pay via Cash or UPI at the Dharti Agri Rentals office. Please quote the invoice number as reference.',
    default_rates JSONB NOT NULL DEFAULT '{
        "tractor_rotavator": {"label": "Tractor + Rotavator", "rate": 1000, "unit": "hour"},
        "tractor": {"label": "Tractor", "rate": 1000, "unit": "hour"},
        "rotavator": {"label": "Rotavator", "rate": 1000, "unit": "hour"},
        "seed_drill": {"label": "Seed Drill", "rate": 900, "unit": "acre"},
        "combine_harvester": {"label": "Combine Harvester", "rate": 2000, "unit": "acre"},
        "straw_reaper": {"label": "Straw Reaper", "rate": 1200, "unit": "acre"},
        "small_tools": {"label": "Small Tools", "rate": 300, "unit": "day"},
        "sprayer": {"label": "Sprayer", "rate": 300, "unit": "day"},
        "water_pump": {"label": "Water Pump", "rate": 300, "unit": "day"}
    }'::jsonb,
    updated_by INT REFERENCES users(id) ON DELETE SET NULL,
    updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP
);

INSERT INTO business_settings (id) VALUES (1) ON CONFLICT (id) DO NOTHING;

COMMIT;
