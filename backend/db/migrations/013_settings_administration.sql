-- Migration 013: Complete Settings & Administration module

-- 1. Extend business_settings singleton table
ALTER TABLE business_settings
  ADD COLUMN IF NOT EXISTS owner_name VARCHAR(120) DEFAULT '',
  ADD COLUMN IF NOT EXISTS business_logo_url TEXT DEFAULT '',
  ADD COLUMN IF NOT EXISTS village_city VARCHAR(120) DEFAULT '',
  ADD COLUMN IF NOT EXISTS state VARCHAR(100) DEFAULT '',
  ADD COLUMN IF NOT EXISTS pin_code VARCHAR(15) DEFAULT '',
  ADD COLUMN IF NOT EXISTS contact_info TEXT DEFAULT '',
  ADD COLUMN IF NOT EXISTS default_deposit_amount NUMERIC(10,2) DEFAULT 1000,
  ADD COLUMN IF NOT EXISTS late_fee_per_day NUMERIC(10,2) DEFAULT 100,
  ADD COLUMN IF NOT EXISTS grace_period_days INTEGER DEFAULT 0,
  ADD COLUMN IF NOT EXISTS damage_deduction_rules TEXT DEFAULT 'Actual repair or replacement cost documented before deducting from security deposit.',
  ADD COLUMN IF NOT EXISTS refund_rules TEXT DEFAULT 'Refundable deposit balance is returned after tool inspection upon return.',
  ADD COLUMN IF NOT EXISTS deposit_billing_unit VARCHAR(20) DEFAULT 'day',
  ADD COLUMN IF NOT EXISTS upi_id VARCHAR(120) DEFAULT '',
  ADD COLUMN IF NOT EXISTS upi_display_name VARCHAR(120) DEFAULT 'Dharti Agri Rentals',
  ADD COLUMN IF NOT EXISTS supported_payment_methods JSONB DEFAULT '["cash","upi"]'::jsonb,
  ADD COLUMN IF NOT EXISTS reminder_enabled BOOLEAN DEFAULT TRUE,
  ADD COLUMN IF NOT EXISTS invoice_prefix VARCHAR(20) DEFAULT 'INV',
  ADD COLUMN IF NOT EXISTS invoice_next_sequence INTEGER DEFAULT 1,
  ADD COLUMN IF NOT EXISTS show_business_details BOOLEAN DEFAULT TRUE,
  ADD COLUMN IF NOT EXISTS show_business_logo BOOLEAN DEFAULT TRUE,
  ADD COLUMN IF NOT EXISTS invoice_footer_message TEXT DEFAULT 'Thank you for choosing Dharti Agri Rentals. Machine hire for farming services is GST-exempt.',
  ADD COLUMN IF NOT EXISTS pdf_invoice_format VARCHAR(30) DEFAULT 'standard',
  ADD COLUMN IF NOT EXISTS tax_enabled BOOLEAN DEFAULT FALSE,
  ADD COLUMN IF NOT EXISTS default_tax_pct NUMERIC(5,2) DEFAULT 0,
  ADD COLUMN IF NOT EXISTS default_subsidy_pct NUMERIC(5,2) DEFAULT 40;

-- 2. Effective-dated rental pricing rules
CREATE TABLE IF NOT EXISTS rental_pricing_rules (
  id SERIAL PRIMARY KEY,
  equipment_type VARCHAR(60) NOT NULL,
  equipment_id INTEGER REFERENCES equipment(id) ON DELETE SET NULL,
  label VARCHAR(120) NOT NULL,
  rate NUMERIC(10,2) NOT NULL CHECK (rate >= 0),
  billing_unit VARCHAR(20) NOT NULL CHECK (billing_unit IN ('hour', 'acre', 'day')),
  effective_from DATE NOT NULL DEFAULT CURRENT_DATE,
  effective_to DATE,
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  includes_operator BOOLEAN NOT NULL DEFAULT TRUE,
  includes_fuel BOOLEAN NOT NULL DEFAULT TRUE,
  notes TEXT,
  created_by INTEGER REFERENCES users(id) ON DELETE SET NULL,
  updated_by INTEGER REFERENCES users(id) ON DELETE SET NULL,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  CHECK (effective_to IS NULL OR effective_to >= effective_from)
);

-- Seed required default rental rates if empty
INSERT INTO rental_pricing_rules (equipment_type, label, rate, billing_unit, effective_from, is_active, includes_operator, includes_fuel, notes)
SELECT * FROM (VALUES
  ('tractor_rotavator', 'Tractor + Rotavator', 1000.00::numeric, 'hour', DATE '2026-04-01', TRUE, TRUE, TRUE, 'Default package rate (GST exempt for farming)'),
  ('seed_drill', 'Seed Drill', 900.00::numeric, 'acre', DATE '2026-04-01', TRUE, TRUE, TRUE, 'Default package rate (GST exempt for farming)'),
  ('combine_harvester', 'Combine Harvester', 2000.00::numeric, 'acre', DATE '2026-04-01', TRUE, TRUE, TRUE, 'Default package rate (GST exempt for farming)'),
  ('small_tools', 'Small Tools', 300.00::numeric, 'day', DATE '2026-04-01', TRUE, FALSE, FALSE, 'Default daily rental rate; refundable deposit ₹1,000')
) AS v(equipment_type, label, rate, billing_unit, effective_from, is_active, includes_operator, includes_fuel, notes)
WHERE NOT EXISTS (SELECT 1 FROM rental_pricing_rules);

-- 3. Effective-dated operator wage rates
CREATE TABLE IF NOT EXISTS operator_wage_rates (
  id SERIAL PRIMARY KEY,
  operator_id INTEGER NOT NULL REFERENCES operators(id) ON DELETE CASCADE,
  hourly_wage NUMERIC(10,2) NOT NULL CHECK (hourly_wage >= 0),
  effective_from DATE NOT NULL DEFAULT CURRENT_DATE,
  effective_to DATE,
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  notes TEXT,
  created_by INTEGER REFERENCES users(id) ON DELETE SET NULL,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  CHECK (effective_to IS NULL OR effective_to >= effective_from)
);

-- Seed current operator wage rates from operators table if empty
INSERT INTO operator_wage_rates (operator_id, hourly_wage, effective_from, is_active, notes)
SELECT o.id, COALESCE(o.hourly_wage, 150), DATE '2026-04-01', TRUE, 'Initial rate imported from operator profile'
FROM operators o
WHERE NOT EXISTS (SELECT 1 FROM operator_wage_rates);

-- 4. User activation flag for User & Role Management
ALTER TABLE users
  ADD COLUMN IF NOT EXISTS is_active BOOLEAN NOT NULL DEFAULT TRUE,
  ADD COLUMN IF NOT EXISTS updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP;

-- 5. Centralized append-only system audit logs
CREATE TABLE IF NOT EXISTS system_audit_logs (
  id SERIAL PRIMARY KEY,
  action VARCHAR(80) NOT NULL,
  module VARCHAR(60) NOT NULL,
  record_id VARCHAR(60),
  previous_values JSONB,
  new_values JSONB,
  reason TEXT,
  performed_by INTEGER REFERENCES users(id) ON DELETE SET NULL,
  performed_by_name VARCHAR(120),
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX IF NOT EXISTS idx_system_audit_logs_module ON system_audit_logs(module);
CREATE INDEX IF NOT EXISTS idx_system_audit_logs_created_at ON system_audit_logs(created_at DESC);
CREATE INDEX IF NOT EXISTS idx_rental_pricing_type_dates ON rental_pricing_rules(equipment_type, effective_from, effective_to);
CREATE INDEX IF NOT EXISTS idx_operator_wage_rates_op_dates ON operator_wage_rates(operator_id, effective_from, effective_to);
