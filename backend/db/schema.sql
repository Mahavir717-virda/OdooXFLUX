-- DHARTI AGRI RENTALS - CLEAN DATABASE SCHEMA
-- PostgreSQL
-- WARNING: This script DROPS existing Dharti tables and their data.
-- Back up your database before running this file.
-- Run this file first, then run seed.sql.

BEGIN;

DROP TABLE IF EXISTS
    farmer_group_members,
    rate_overrides,
    farmer_groups,
    subsidy_claims,
    operator_payments,
    spare_parts,
    fuel_logs,
    maintenance,
    payments,
    invoices,
    tool_rentals,
    work_logs,
    booking_assignments,
    bookings,
    equipment,
    operators,
    farmers,
    villages,
    users
CASCADE;

CREATE TABLE users (
    id SERIAL PRIMARY KEY,
    name VARCHAR(100) NOT NULL,
    email VARCHAR(150) NOT NULL UNIQUE,
    phone VARCHAR(15) UNIQUE,
    password VARCHAR(255) NOT NULL,
    role VARCHAR(20) NOT NULL
        CHECK (role IN ('admin', 'manager', 'operator', 'farmer')),
    created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE villages (
    id SERIAL PRIMARY KEY,
    name VARCHAR(100) NOT NULL UNIQUE,
    district VARCHAR(100),
    created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE farmers (
    id SERIAL PRIMARY KEY,
    user_id INT NOT NULL UNIQUE REFERENCES users(id) ON DELETE CASCADE,
    village_id INT REFERENCES villages(id) ON DELETE SET NULL,
    address TEXT,
    created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE farmer_audit_logs (
    id SERIAL PRIMARY KEY,
    farmer_id INT NOT NULL REFERENCES farmers(id) ON DELETE CASCADE,
    updated_fields TEXT[] NOT NULL,
    previous_values JSONB NOT NULL,
    new_values JSONB NOT NULL,
    updated_by INT REFERENCES users(id) ON DELETE SET NULL,
    created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE operators (
    id SERIAL PRIMARY KEY,
    user_id INT NOT NULL UNIQUE REFERENCES users(id) ON DELETE CASCADE,
    phone VARCHAR(15),
    hourly_wage DECIMAL(10,2) NOT NULL DEFAULT 150.00 CHECK (hourly_wage >= 0),
    status VARCHAR(20) NOT NULL DEFAULT 'available'
        CHECK (status IN ('available', 'assigned', 'on_leave', 'inactive')),
    created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE equipment (
    id SERIAL PRIMARY KEY,
    name VARCHAR(100) NOT NULL UNIQUE,
    equipment_type VARCHAR(50) NOT NULL
        CHECK (equipment_type IN (
            'tractor', 'seed_drill', 'combine_harvester',
            'straw_reaper', 'rotavator', 'sprayer', 'water_pump'
        )),
    rental_rate DECIMAL(10,2) NOT NULL CHECK (rental_rate >= 0),
    rental_unit VARCHAR(20) NOT NULL
        CHECK (rental_unit IN ('hour', 'acre', 'day')),
    meter_reading DECIMAL(10,2) NOT NULL DEFAULT 0 CHECK (meter_reading >= 0),
    status VARCHAR(20) NOT NULL DEFAULT 'available'
        CHECK (status IN ('available', 'booked', 'in_use', 'maintenance', 'retired')),
    created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP
);

-- All requested field details are stored on bookings.
-- Keep request_source explicitly defined here.
CREATE TABLE bookings (
    id SERIAL PRIMARY KEY,
    farmer_id INT NOT NULL REFERENCES farmers(id) ON DELETE RESTRICT,
    village_id INT REFERENCES villages(id) ON DELETE SET NULL,
    equipment_type VARCHAR(50) NOT NULL
        CHECK (equipment_type IN (
            'tractor', 'seed_drill', 'combine_harvester',
            'straw_reaper', 'rotavator', 'sprayer', 'water_pump'
        )),
    booking_date DATE NOT NULL DEFAULT CURRENT_DATE,
    requested_date DATE NOT NULL,
    area_acres DECIMAL(10,2) CHECK (area_acres IS NULL OR area_acres >= 0),
    crop VARCHAR(100),
    request_source VARCHAR(20) NOT NULL DEFAULT 'phone'
        CHECK (request_source IN ('phone', 'missed_call', 'whatsapp', 'walk_in')),
    voice_note_url TEXT,
    status VARCHAR(20) NOT NULL DEFAULT 'pending'
        CHECK (status IN ('pending', 'confirmed', 'assigned', 'in_progress', 'completed', 'cancelled')),
    notes TEXT,
    created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE booking_assignments (
    id SERIAL PRIMARY KEY,
    booking_id INT NOT NULL REFERENCES bookings(id) ON DELETE CASCADE,
    equipment_id INT NOT NULL REFERENCES equipment(id) ON DELETE RESTRICT,
    operator_id INT REFERENCES operators(id) ON DELETE SET NULL,
    start_time TIMESTAMP NOT NULL,
    end_time TIMESTAMP NOT NULL,
    travel_minutes INT NOT NULL DEFAULT 0 CHECK (travel_minutes >= 0),
    status VARCHAR(20) NOT NULL DEFAULT 'assigned'
        CHECK (status IN ('assigned', 'en_route', 'in_progress', 'completed', 'cancelled')),
    CHECK (end_time > start_time)
);

CREATE TABLE work_logs (
    id SERIAL PRIMARY KEY,
    booking_id INT NOT NULL REFERENCES bookings(id) ON DELETE CASCADE,
    start_meter DECIMAL(10,2) CHECK (start_meter IS NULL OR start_meter >= 0),
    end_meter DECIMAL(10,2) CHECK (end_meter IS NULL OR end_meter >= 0),
    actual_hours DECIMAL(10,2) CHECK (actual_hours IS NULL OR actual_hours >= 0),
    actual_area_acres DECIMAL(10,2) CHECK (actual_area_acres IS NULL OR actual_area_acres >= 0),
    photo_url TEXT,
    farmer_confirmed BOOLEAN NOT NULL DEFAULT FALSE,
    completed_at TIMESTAMP
);

CREATE TABLE tool_rentals (
    id SERIAL PRIMARY KEY,
    farmer_id INT NOT NULL REFERENCES farmers(id) ON DELETE RESTRICT,
    equipment_id INT NOT NULL REFERENCES equipment(id) ON DELETE RESTRICT,
    checkout_date DATE NOT NULL DEFAULT CURRENT_DATE,
    expected_return_date DATE NOT NULL,
    actual_return_date DATE,
    deposit_amount DECIMAL(10,2) NOT NULL DEFAULT 0 CHECK (deposit_amount >= 0),
    rental_amount DECIMAL(10,2) NOT NULL CHECK (rental_amount >= 0),
    condition_before TEXT,
    condition_after TEXT,
    late_fee DECIMAL(10,2) NOT NULL DEFAULT 0 CHECK (late_fee >= 0),
    damage_deduction DECIMAL(10,2) NOT NULL DEFAULT 0 CHECK (damage_deduction >= 0),
    refund_amount DECIMAL(10,2) NOT NULL DEFAULT 0 CHECK (refund_amount >= 0),
    status VARCHAR(20) NOT NULL DEFAULT 'checked_out'
        CHECK (status IN ('checked_out', 'returned', 'overdue', 'damaged')),
    created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE SEQUENCE IF NOT EXISTS invoice_number_seq START WITH 1 INCREMENT BY 1;

CREATE TABLE invoices (
    id SERIAL PRIMARY KEY,
    invoice_number VARCHAR(32) UNIQUE,
    booking_id INT UNIQUE REFERENCES bookings(id) ON DELETE RESTRICT,
    tool_rental_id INT UNIQUE REFERENCES tool_rentals(id) ON DELETE RESTRICT,
    subtotal_amount DECIMAL(12,2) NOT NULL DEFAULT 0 CHECK (subtotal_amount >= 0),
    additional_charges DECIMAL(12,2) NOT NULL DEFAULT 0 CHECK (additional_charges >= 0),
    deductions_amount DECIMAL(12,2) NOT NULL DEFAULT 0 CHECK (deductions_amount >= 0),
    deposit_applied DECIMAL(12,2) NOT NULL DEFAULT 0 CHECK (deposit_applied >= 0),
    total_amount DECIMAL(12,2) NOT NULL CHECK (total_amount >= 0),
    paid_amount DECIMAL(12,2) NOT NULL DEFAULT 0 CHECK (paid_amount >= 0),
    balance_amount DECIMAL(12,2) NOT NULL DEFAULT 0 CHECK (balance_amount >= 0),
    tax_amount DECIMAL(12,2) NOT NULL DEFAULT 0 CHECK (tax_amount >= 0),
    status VARCHAR(20) NOT NULL DEFAULT 'unpaid'
        CHECK (status IN ('draft', 'unpaid', 'partial', 'paid', 'overdue', 'cancelled')),
    service_description TEXT,
    notes TEXT,
    cancelled_reason TEXT,
    cancelled_by INT REFERENCES users(id) ON DELETE SET NULL,
    cancelled_at TIMESTAMP,
    finalized_at TIMESTAMP,
    invoice_date DATE NOT NULL DEFAULT CURRENT_DATE,
    due_date DATE,
    created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CHECK (
        (booking_id IS NOT NULL AND tool_rental_id IS NULL) OR
        (booking_id IS NULL AND tool_rental_id IS NOT NULL)
    ),
    CHECK (paid_amount + balance_amount = total_amount)
);

CREATE TABLE invoice_audit_logs (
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

CREATE TABLE business_settings (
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

CREATE TABLE payments (
    id SERIAL PRIMARY KEY,
    receipt_number VARCHAR(32) UNIQUE,
    invoice_id INT NOT NULL REFERENCES invoices(id) ON DELETE RESTRICT,
    amount DECIMAL(12,2) NOT NULL CHECK (amount > 0),
    payment_method VARCHAR(20) NOT NULL
        CHECK (payment_method IN ('cash', 'upi', 'bank_transfer')),
    transaction_id VARCHAR(100),
    payment_date TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    recorded_by INT REFERENCES users(id) ON DELETE SET NULL,
    notes TEXT,
    proof_url TEXT,
    verification_status VARCHAR(25) NOT NULL DEFAULT 'verified'
        CHECK (verification_status IN ('verified', 'pending_verification', 'reversed')),
    verified_by INT REFERENCES users(id) ON DELETE SET NULL,
    verified_at TIMESTAMP,
    idempotency_key VARCHAR(120) UNIQUE,
    is_reversed BOOLEAN NOT NULL DEFAULT FALSE,
    reversal_reason TEXT,
    reversed_by INT REFERENCES users(id) ON DELETE SET NULL,
    reversed_at TIMESTAMP,
    updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE payment_reminders (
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

CREATE TABLE maintenance (
    id SERIAL PRIMARY KEY,
    equipment_id INT NOT NULL REFERENCES equipment(id) ON DELETE CASCADE,
    maintenance_type VARCHAR(50),
    description TEXT,
    meter_reading DECIMAL(10,2) CHECK (meter_reading IS NULL OR meter_reading >= 0),
    cost DECIMAL(10,2) NOT NULL DEFAULT 0 CHECK (cost >= 0),
    maintenance_date DATE,
    next_service_hours DECIMAL(10,2),
    status VARCHAR(20) NOT NULL DEFAULT 'pending'
        CHECK (status IN ('pending', 'in_progress', 'completed')),
    created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE fuel_logs (
    id SERIAL PRIMARY KEY,
    equipment_id INT NOT NULL REFERENCES equipment(id) ON DELETE CASCADE,
    booking_id INT REFERENCES bookings(id) ON DELETE SET NULL,
    fuel_litres DECIMAL(10,2) NOT NULL CHECK (fuel_litres > 0),
    price_per_litre DECIMAL(10,2) NOT NULL CHECK (price_per_litre >= 0),
    total_cost DECIMAL(10,2) NOT NULL CHECK (total_cost >= 0),
    date DATE NOT NULL DEFAULT CURRENT_DATE
);

CREATE TABLE spare_parts (
    id SERIAL PRIMARY KEY,
    name VARCHAR(100) NOT NULL,
    quantity DECIMAL(10,2) NOT NULL DEFAULT 0 CHECK (quantity >= 0),
    unit VARCHAR(20) NOT NULL,
    price DECIMAL(10,2) NOT NULL CHECK (price >= 0),
    created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE operator_payments (
    id SERIAL PRIMARY KEY,
    operator_id INT NOT NULL REFERENCES operators(id) ON DELETE RESTRICT,
    booking_id INT REFERENCES bookings(id) ON DELETE SET NULL,
    hours_worked DECIMAL(10,2) NOT NULL DEFAULT 0 CHECK (hours_worked >= 0),
    amount DECIMAL(10,2) NOT NULL CHECK (amount >= 0),
    payment_date DATE NOT NULL DEFAULT CURRENT_DATE,
    status VARCHAR(20) NOT NULL DEFAULT 'pending'
        CHECK (status IN ('pending', 'paid')),
    created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE subsidy_claims (
    id SERIAL PRIMARY KEY,
    equipment_id INT NOT NULL REFERENCES equipment(id) ON DELETE RESTRICT,
    purchase_amount DECIMAL(12,2) NOT NULL CHECK (purchase_amount >= 0),
    subsidy_percentage DECIMAL(5,2) NOT NULL
        CHECK (subsidy_percentage >= 0 AND subsidy_percentage <= 100),
    claimed_amount DECIMAL(12,2) NOT NULL CHECK (claimed_amount >= 0),
    amount_received DECIMAL(12,2) NOT NULL DEFAULT 0 CHECK (amount_received >= 0),
    status VARCHAR(20) NOT NULL DEFAULT 'submitted'
        CHECK (status IN ('draft', 'submitted', 'approved', 'rejected', 'disbursed')),
    claim_date DATE NOT NULL DEFAULT CURRENT_DATE,
    created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE operational_expenses (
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

CREATE TABLE rainfall_records (
    id SERIAL PRIMARY KEY,
    village_id INT NOT NULL REFERENCES villages(id) ON DELETE CASCADE,
    rainfall_mm DECIMAL(8,2) NOT NULL CHECK (rainfall_mm >= 0),
    recorded_date DATE NOT NULL,
    created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    UNIQUE (village_id, recorded_date)
);

CREATE TABLE farmer_groups (
    id SERIAL PRIMARY KEY,
    name VARCHAR(100) NOT NULL,
    village_id INT REFERENCES villages(id) ON DELETE SET NULL,
    created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE farmer_group_members (
    id SERIAL PRIMARY KEY,
    group_id INT NOT NULL REFERENCES farmer_groups(id) ON DELETE CASCADE,
    farmer_id INT NOT NULL REFERENCES farmers(id) ON DELETE CASCADE,
    UNIQUE (group_id, farmer_id)
);

CREATE TABLE rate_overrides (
    id SERIAL PRIMARY KEY,
    group_id INT NOT NULL REFERENCES farmer_groups(id) ON DELETE CASCADE,
    equipment_type VARCHAR(50) NOT NULL,
    special_rate DECIMAL(10,2) NOT NULL CHECK (special_rate >= 0),
    UNIQUE (group_id, equipment_type)
);

CREATE INDEX idx_bookings_requested_date ON bookings(requested_date);
CREATE INDEX idx_bookings_booking_date ON bookings(booking_date);
CREATE INDEX idx_bookings_farmer_id ON bookings(farmer_id);
CREATE INDEX idx_bookings_status ON bookings(status);
CREATE INDEX idx_booking_assignments_equipment_id ON booking_assignments(equipment_id);
CREATE INDEX idx_booking_assignments_operator_id ON booking_assignments(operator_id);
CREATE INDEX idx_booking_assignments_start_time ON booking_assignments(start_time);
CREATE INDEX idx_equipment_type ON equipment(equipment_type);
CREATE INDEX idx_equipment_status ON equipment(status);
CREATE INDEX idx_farmers_village_id ON farmers(village_id);
CREATE INDEX idx_invoices_status ON invoices(status);
CREATE INDEX idx_payments_invoice_id ON payments(invoice_id);
CREATE INDEX idx_payments_verification_status ON payments(verification_status);
CREATE INDEX idx_payments_is_reversed ON payments(is_reversed);
CREATE INDEX idx_payment_reminders_invoice_id ON payment_reminders(invoice_id);
CREATE INDEX idx_invoices_invoice_number ON invoices(invoice_number);
CREATE INDEX idx_invoices_invoice_date ON invoices(invoice_date);
CREATE INDEX idx_invoices_due_date ON invoices(due_date);
CREATE INDEX idx_invoice_audit_logs_invoice_id ON invoice_audit_logs(invoice_id);
CREATE INDEX idx_tool_rentals_farmer_id ON tool_rentals(farmer_id);
CREATE INDEX idx_maintenance_equipment_id ON maintenance(equipment_id);
CREATE INDEX idx_operational_expenses_date ON operational_expenses(expense_date);
CREATE INDEX idx_operational_expenses_category ON operational_expenses(category);
CREATE INDEX idx_operational_expenses_equipment_id ON operational_expenses(equipment_id);
CREATE INDEX idx_rainfall_village_date ON rainfall_records(village_id, recorded_date);

COMMIT;