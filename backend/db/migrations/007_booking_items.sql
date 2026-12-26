-- Backward-compatible multi-rental support for bookings
-- Keeps existing bookings table and all historical rows intact.

CREATE TABLE IF NOT EXISTS booking_items (
    id SERIAL PRIMARY KEY,
    booking_id INT NOT NULL REFERENCES bookings(id) ON DELETE CASCADE,
    equipment_type VARCHAR(50) NOT NULL,
    label VARCHAR(100) NOT NULL,
    unit_rate DECIMAL(10,2) NOT NULL CHECK (unit_rate >= 0),
    billing_unit VARCHAR(20) NOT NULL CHECK (billing_unit IN ('hour', 'acre', 'day')),
    quantity INT NOT NULL DEFAULT 1 CHECK (quantity > 0),
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX IF NOT EXISTS idx_booking_items_booking_id ON booking_items(booking_id);
CREATE INDEX IF NOT EXISTS idx_booking_items_equipment_type ON booking_items(equipment_type);
