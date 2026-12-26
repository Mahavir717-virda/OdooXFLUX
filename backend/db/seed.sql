-- DHARTI AGRI RENTALS - DEMO SEED DATA
-- Run only after schema.sql has completed successfully.
-- Safe to run more than once for these demo records.
-- Password strings below are placeholders, NOT valid login credentials.
-- Replace them with real bcrypt hashes before testing authentication.

BEGIN;

-- 1. Villages
INSERT INTO villages (name, district)
VALUES
    ('Rampur', 'Indore'),
    ('Kheda', 'Indore'),
    ('Borsad', 'Indore')
ON CONFLICT (name) DO NOTHING;

-- 2. Users
INSERT INTO users (name, email, phone, password, role)
VALUES
    -- Demo/dev only password for admin@dhartiagri.com: Admin@123 (change before production)
    ('Admin User', 'admin@dhartiagri.com', '9000000001', '$2b$10$k.DhQS7LGaMATKWirk3iKeegHdiWhK00j1FMRETRZ0X9R.6/huB3G', 'admin'),
    -- Demo/dev only password for manager@dhartiagri.com: Manager@123 (change before production)
    ('Manager User', 'manager@dhartiagri.com', '9000000002', '$2b$10$SMJIEb4bBq0fCoQLu2yNredN.SsXX5wFz3r0n2Jmg0MtZ1yK7nHyG', 'manager'),
    -- Demo/dev only password for farmers: Farmer@123 (change before production)
    ('Ramesh Patel', 'ramesh@farmer.com', '9000000101', '$2b$10$qXsOOqyt96p54.HKfsombOcwVnjJbv9xQ5X8Rr6jenmZsl8tQ5nzy', 'farmer'),
    ('Suresh Desai', 'suresh@farmer.com', '9000000102', '$2b$10$f5.b1U67IgONHlHc6r7Kbu/yfwRIqchagTxQPwmd9MPB3FzAlf6Ym', 'farmer'),
    ('Mahesh Parmar', 'mahesh@farmer.com', '9000000103', '$2b$10$4TxRd68RPK0NuF1fZD09ZeOQwWlfr8wCJiEJB1nsK0qeFp2Vp7OZi', 'farmer'),
    -- Demo/dev only password for operators: Operator@123 (change before production)
    ('Vikram Singh', 'vikram@operator.com', '9000000201', '$2b$10$nMHihaUMwLtyZqRuhtriPeKZoKaC3tNExlCLC3tXJLZjbVmINzr.C', 'operator'),
    ('Ajay Kumar', 'ajay@operator.com', '9000000202', '$2b$10$zqtJ8CtO16w55cpTRJQVl..wNjCeK8bvNfQ3O.NXYOXv2xAmY4Ro6', 'operator'),
    ('Deepak Yadav', 'deepak@operator.com', '9000000203', '$2b$10$zME8SD/fXoAmAShInWjNS.kjYNRzhPO.6qE4xZ5lSl3ngYoB7TOgq', 'operator')
ON CONFLICT (email) DO NOTHING;

-- 3. Farmer profiles: resolve user and village IDs by unique text values.
INSERT INTO farmers (user_id, village_id, address)
SELECT u.id, v.id, x.address
FROM (VALUES
    ('ramesh@farmer.com', 'Rampur', 'Near Water Tank, Rampur'),
    ('suresh@farmer.com', 'Kheda', 'Main Road, Kheda'),
    ('mahesh@farmer.com', 'Borsad', 'Temple Street, Borsad')
) AS x(email, village_name, address)
JOIN users u ON u.email = x.email
JOIN villages v ON v.name = x.village_name
ON CONFLICT (user_id) DO NOTHING;

-- 4. Operator profiles
INSERT INTO operators (user_id, phone, status)
SELECT u.id, u.phone, 'available'
FROM users u
WHERE u.email IN (
    'vikram@operator.com',
    'ajay@operator.com',
    'deepak@operator.com'
)
ON CONFLICT (user_id) DO NOTHING;

-- 5. Equipment
-- Rates follow the supplied problem statement where applicable:
-- Tractor + Rotavator ₹1,000/hour; Seed Drill ₹900/acre;
-- Combine Harvester ₹2,000/acre; Small Tools ₹300/day.
-- Tractor and rotavator are represented as separate inventory assets.
INSERT INTO equipment (name, equipment_type, rental_rate, rental_unit, meter_reading, status)
VALUES
    ('Mahindra 575 DI Tractor', 'tractor', 1000.00, 'hour', 1200.50, 'available'),
    ('John Deere 5050D Tractor', 'tractor', 1000.00, 'hour', 850.00, 'available'),
    ('Shaktiman Seed Drill', 'seed_drill', 900.00, 'acre', 310.00, 'available'),
    ('National Combine Harvester', 'combine_harvester', 2000.00, 'acre', 540.25, 'available'),
    ('Fieldking Rotavator', 'rotavator', 0.00, 'hour', 420.00, 'available'),
    ('Battery Knapsack Sprayer', 'sprayer', 300.00, 'day', 0.00, 'available'),
    ('Kirloskar Water Pump', 'water_pump', 300.00, 'day', 110.00, 'available')
ON CONFLICT (name) DO NOTHING;

-- 6. Bookings: resolve farmer and village IDs; no numeric IDs are hardcoded.
INSERT INTO bookings (
    farmer_id, village_id, equipment_type, booking_date,
    requested_date, area_acres, crop, request_source, status, notes
)
SELECT
    f.id,
    v.id,
    b.equipment_type,
    b.booking_date,
    b.requested_date,
    b.area_acres,
    b.crop,
    b.request_source,
    b.status,
    b.notes
FROM (VALUES
    ('ramesh@farmer.com', 'Rampur', 'tractor', DATE '2026-12-26', DATE '2026-12-27', 4.50, 'Wheat', 'phone', 'confirmed', 'Morning slot preferred'),
    ('suresh@farmer.com', 'Kheda', 'seed_drill', DATE '2026-12-26', DATE '2026-12-28', 6.00, 'Soybean', 'whatsapp', 'pending', 'Needs operator'),
    ('mahesh@farmer.com', 'Borsad', 'combine_harvester', DATE '2026-12-26', DATE '2026-12-30', 8.00, 'Wheat', 'walk_in', 'pending', 'Full field harvesting')
) AS b(email, village_name, equipment_type, booking_date, requested_date, area_acres, crop, request_source, status, notes)
JOIN users u ON u.email = b.email
JOIN farmers f ON f.user_id = u.id
JOIN villages v ON v.name = b.village_name
WHERE NOT EXISTS (
    SELECT 1
    FROM bookings existing
    WHERE existing.farmer_id = f.id
      AND existing.requested_date = b.requested_date
      AND existing.equipment_type = b.equipment_type
);

-- 7. Rainfall records
INSERT INTO rainfall_records (village_id, rainfall_mm, recorded_date)
SELECT v.id, x.rainfall_mm, x.recorded_date
FROM (VALUES
    ('Rampur', 12.50, DATE '2026-12-26'),
    ('Kheda', 5.00, DATE '2026-12-26'),
    ('Borsad', 0.00, DATE '2026-12-26')
) AS x(village_name, rainfall_mm, recorded_date)
JOIN villages v ON v.name = x.village_name
ON CONFLICT (village_id, recorded_date) DO NOTHING;

-- 8. Maintenance records
INSERT INTO maintenance (
    equipment_id, maintenance_type, description,
    meter_reading, cost, maintenance_date,
    next_service_hours, status
)
SELECT
    e.id,
    x.maintenance_type,
    x.description,
    x.meter_reading,
    x.cost,
    x.maintenance_date,
    x.next_service_hours,
    x.status
FROM (VALUES
    ('Mahindra 575 DI Tractor', 'oil_change', 'Engine oil and filter replacement', 1180.00, 2500.00, DATE '2026-12-10', 1400.00, 'completed'),
    ('National Combine Harvester', 'blade_check', 'Harvester blade sharpening and inspection', 540.00, 1800.00, DATE '2026-12-15', 700.00, 'pending')
) AS x(equipment_name, maintenance_type, description, meter_reading, cost, maintenance_date, next_service_hours, status)
JOIN equipment e ON e.name = x.equipment_name
WHERE NOT EXISTS (
    SELECT 1
    FROM maintenance m
    WHERE m.equipment_id = e.id
      AND m.maintenance_type = x.maintenance_type
      AND m.maintenance_date = x.maintenance_date
);

-- 8b. Demo Spare Parts
INSERT INTO spare_parts (name, part_code, category, quantity, unit, price, min_stock)
SELECT x.name, x.part_code, x.category, x.quantity, x.unit, x.price, x.min_stock
FROM (VALUES
    ('Engine Oil Filter', 'SP-OIL-01', 'Filter', 12, 'pcs', 350.00, 3),
    ('Air Filter Element', 'SP-AIR-01', 'Filter', 8, 'pcs', 480.00, 2),
    ('Harvester V-Belt', 'SP-BLT-01', 'Belt', 5, 'pcs', 950.00, 2),
    ('Engine Oil 15W-40', 'SP-OIL-15', 'Oil', 25, 'L', 290.00, 5)
) AS x(name, part_code, category, quantity, unit, price, min_stock)
WHERE NOT EXISTS (
    SELECT 1 FROM spare_parts sp WHERE sp.name = x.name
);

COMMIT;

-- 9. Verify demo data
SELECT 'users' AS table_name, COUNT(*) AS total FROM users
UNION ALL SELECT 'villages', COUNT(*) FROM villages
UNION ALL SELECT 'farmers', COUNT(*) FROM farmers
UNION ALL SELECT 'operators', COUNT(*) FROM operators
UNION ALL SELECT 'equipment', COUNT(*) FROM equipment
UNION ALL SELECT 'bookings', COUNT(*) FROM bookings
UNION ALL SELECT 'rainfall_records', COUNT(*) FROM rainfall_records
UNION ALL SELECT 'maintenance', COUNT(*) FROM maintenance;

-- Verify required bookings columns exist
SELECT column_name, data_type
FROM information_schema.columns
WHERE table_schema = current_schema()
  AND table_name = 'bookings'
ORDER BY ordinal_position;