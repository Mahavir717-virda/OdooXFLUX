-- Task 4 stabilization: add UI-backed optional fields across master data and spare parts.
-- All statements use IF NOT EXISTS so this migration is safe to re-run.

ALTER TABLE farmers ADD COLUMN IF NOT EXISTS land_area DECIMAL(10,2) CHECK (land_area IS NULL OR land_area >= 0);
ALTER TABLE farmers ADD COLUMN IF NOT EXISTS status VARCHAR(20) NOT NULL DEFAULT 'active';

ALTER TABLE villages ADD COLUMN IF NOT EXISTS taluka VARCHAR(100);
ALTER TABLE villages ADD COLUMN IF NOT EXISTS pincode VARCHAR(15);
ALTER TABLE villages ADD COLUMN IF NOT EXISTS distance_km DECIMAL(8,2) CHECK (distance_km IS NULL OR distance_km >= 0);

ALTER TABLE equipment ADD COLUMN IF NOT EXISTS code VARCHAR(50);
ALTER TABLE equipment ADD COLUMN IF NOT EXISTS model VARCHAR(100);

ALTER TABLE operators ADD COLUMN IF NOT EXISTS license_number VARCHAR(100);
ALTER TABLE operators ADD COLUMN IF NOT EXISTS skills TEXT;

ALTER TABLE spare_parts ADD COLUMN IF NOT EXISTS part_code VARCHAR(50);
ALTER TABLE spare_parts ADD COLUMN IF NOT EXISTS category VARCHAR(100);
ALTER TABLE spare_parts ADD COLUMN IF NOT EXISTS min_stock DECIMAL(10,2) NOT NULL DEFAULT 0 CHECK (min_stock >= 0);
