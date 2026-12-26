-- Stage 4 features: saved farmer fields, Hindi confirmations, straw reaper follow-up, tractor EMIs

CREATE TABLE IF NOT EXISTS farmer_fields (
    id SERIAL PRIMARY KEY,
    farmer_id INT NOT NULL REFERENCES farmers(id) ON DELETE CASCADE,
    village_id INT REFERENCES villages(id) ON DELETE SET NULL,
    name VARCHAR(100) NOT NULL,
    area_acres DECIMAL(10,2) NOT NULL CHECK (area_acres > 0),
    area_bigha DECIMAL(10,2) CHECK (area_bigha IS NULL OR area_bigha >= 0),
    bigha_to_acres_factor DECIMAL(6,4) NOT NULL DEFAULT 0.6250 CHECK (bigha_to_acres_factor > 0),
    created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP
);

ALTER TABLE bookings ADD COLUMN IF NOT EXISTS confirmation_message_hi TEXT;
ALTER TABLE bookings ADD COLUMN IF NOT EXISTS parent_booking_id INT REFERENCES bookings(id) ON DELETE SET NULL;

CREATE TABLE IF NOT EXISTS tractor_emis (
    id SERIAL PRIMARY KEY,
    equipment_id INT NOT NULL REFERENCES equipment(id) ON DELETE CASCADE,
    lender_name VARCHAR(120),
    emi_amount DECIMAL(12,2) NOT NULL CHECK (emi_amount > 0),
    due_date DATE NOT NULL,
    status VARCHAR(20) NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'paid')),
    paid_date DATE,
    created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX IF NOT EXISTS idx_farmer_fields_farmer_id ON farmer_fields(farmer_id);
CREATE INDEX IF NOT EXISTS idx_bookings_parent_booking_id ON bookings(parent_booking_id);
CREATE INDEX IF NOT EXISTS idx_tractor_emis_equipment_id ON tractor_emis(equipment_id);
