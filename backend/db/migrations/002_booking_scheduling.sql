-- Apply this once to databases created before the booking/scheduling module.
ALTER TABLE bookings ADD COLUMN IF NOT EXISTS priority_approved BOOLEAN NOT NULL DEFAULT FALSE;
ALTER TABLE bookings ADD COLUMN IF NOT EXISTS priority_reason TEXT;
ALTER TABLE bookings ADD COLUMN IF NOT EXISTS priority_approved_by INT REFERENCES users(id) ON DELETE SET NULL;
ALTER TABLE maintenance ADD COLUMN IF NOT EXISTS scheduled_end_date DATE;

CREATE TABLE IF NOT EXISTS village_travel_times (
    id SERIAL PRIMARY KEY,
    from_village_id INT NOT NULL REFERENCES villages(id) ON DELETE CASCADE,
    to_village_id INT NOT NULL REFERENCES villages(id) ON DELETE CASCADE,
    travel_minutes INT NOT NULL CHECK (travel_minutes >= 0),
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    UNIQUE (from_village_id, to_village_id),
    CHECK (from_village_id <> to_village_id)
);

CREATE INDEX IF NOT EXISTS idx_booking_assignments_equipment_window ON booking_assignments(equipment_id, start_time, end_time);
CREATE INDEX IF NOT EXISTS idx_booking_assignments_operator_window ON booking_assignments(operator_id, start_time, end_time);
CREATE INDEX IF NOT EXISTS idx_village_travel_times_route ON village_travel_times(from_village_id, to_village_id);
