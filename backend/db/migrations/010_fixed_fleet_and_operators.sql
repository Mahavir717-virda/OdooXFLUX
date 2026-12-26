-- Migration 010: Fixed fleet counts & 10 operators
-- Safe & idempotent (never drops or resets existing rows).
-- Target fleet counts:
--   8 Tractor + Rotavator (tractor, ₹1000/hour)
--   5 Seed Drills (seed_drill, ₹900/acre)
--   2 Combine Harvesters (combine_harvester, ₹2000/acre)
--   2 Straw Reapers (straw_reaper, ₹800/acre)
--   10 Operators (existing 3 + 7 new; demo password: Operator@123)

BEGIN;

-- 1. Equipment (keeps existing rows intact; inserts only missing units by unique name)
INSERT INTO equipment (name, equipment_type, rental_rate, rental_unit, meter_reading, status)
VALUES
    -- Tractors (existing #1, #2 + 6 new = 8)
    ('Tractor + Rotavator 3', 'tractor', 1000.00, 'hour', 0.00, 'available'),
    ('Tractor + Rotavator 4', 'tractor', 1000.00, 'hour', 0.00, 'available'),
    ('Tractor + Rotavator 5', 'tractor', 1000.00, 'hour', 0.00, 'available'),
    ('Tractor + Rotavator 6', 'tractor', 1000.00, 'hour', 0.00, 'available'),
    ('Tractor + Rotavator 7', 'tractor', 1000.00, 'hour', 0.00, 'available'),
    ('Tractor + Rotavator 8', 'tractor', 1000.00, 'hour', 0.00, 'available'),
    -- Seed Drills (existing #3 + 4 new = 5)
    ('Seed Drill 2', 'seed_drill', 900.00, 'acre', 0.00, 'available'),
    ('Seed Drill 3', 'seed_drill', 900.00, 'acre', 0.00, 'available'),
    ('Seed Drill 4', 'seed_drill', 900.00, 'acre', 0.00, 'available'),
    ('Seed Drill 5', 'seed_drill', 900.00, 'acre', 0.00, 'available'),
    -- Combine Harvesters (existing #4 + 1 new = 2)
    ('Combine Harvester 2', 'combine_harvester', 2000.00, 'acre', 0.00, 'available'),
    -- Straw Reapers (0 existing + 2 new = 2)
    ('Straw Reaper 1', 'straw_reaper', 800.00, 'acre', 0.00, 'available'),
    ('Straw Reaper 2', 'straw_reaper', 800.00, 'acre', 0.00, 'available')
ON CONFLICT (name) DO NOTHING;

-- 2. Operators (7 new users with bcrypt-hashed Operator@123 -> total 10 operators)
INSERT INTO users (name, email, phone, password, role)
VALUES
    ('Raju Sharma', 'raju@operator.com', '9000000204', '$2b$10$W2st9RN13h1/R1mvQj8EPuXjMT9mhG.qPHoC9vHeSsjMfpOc/nlam', 'operator'),
    ('Sandeep Verma', 'sandeep@operator.com', '9000000205', '$2b$10$2bWfoFkhHppwBwgdtn3lUOCRoY4oeH8DNxXSWvtj4F2hYL2Zz1J5a', 'operator'),
    ('Manoj Patel', 'manoj@operator.com', '9000000206', '$2b$10$.5G0xMIsu.f5CN1QTFJ4/exMD4BxMW15B.pZwkRFbgMDDKHKQAi.a', 'operator'),
    ('Karan Chauhan', 'karan@operator.com', '9000000207', '$2b$10$sixuLIO0X4gDYXt6MjlVWeF6If2Bnwpo0Hxs7BrAa54yF80eMo20i', 'operator'),
    ('Dinesh Rathore', 'dinesh@operator.com', '9000000208', '$2b$10$QxrnPEEB.R71QjxtT2SUnONBto/85WKkRHibyIPjzuxTMEIo22KBq', 'operator'),
    ('Suresh Solanki', 'suresh.op@operator.com', '9000000209', '$2b$10$8gl1xg7KaH9c1hxzUCzgNeG/erpaTwVj2mn17GM.xuyQvlZbKY4F.', 'operator'),
    ('Prakash Meena', 'prakash@operator.com', '9000000210', '$2b$10$YqaeqGpbamvzxZ1o.wqy7uYzfbB00efjWAMWcealsPP3XQDJWr5p6', 'operator')
ON CONFLICT (email) DO NOTHING;

INSERT INTO operators (user_id, phone, status)
SELECT u.id, u.phone, 'available'
FROM users u
WHERE u.role = 'operator'
ON CONFLICT (user_id) DO NOTHING;

COMMIT;
