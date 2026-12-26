-- Apply after 002.  Existing duplicate work logs must be resolved before the
-- unique index can be created; the design has no multiple-visit identifier.
CREATE UNIQUE INDEX IF NOT EXISTS idx_work_logs_one_per_booking ON work_logs(booking_id);
ALTER TABLE tool_rentals ADD COLUMN IF NOT EXISTS daily_rate DECIMAL(10,2) NOT NULL DEFAULT 300 CHECK (daily_rate >= 0);

CREATE TABLE IF NOT EXISTS maintenance_parts (
    id SERIAL PRIMARY KEY,
    maintenance_id INT NOT NULL REFERENCES maintenance(id) ON DELETE CASCADE,
    spare_part_id INT NOT NULL REFERENCES spare_parts(id) ON DELETE RESTRICT,
    quantity_used DECIMAL(10,2) NOT NULL CHECK (quantity_used > 0),
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    UNIQUE (maintenance_id, spare_part_id)
);
CREATE INDEX IF NOT EXISTS idx_maintenance_parts_maintenance_id ON maintenance_parts(maintenance_id);
