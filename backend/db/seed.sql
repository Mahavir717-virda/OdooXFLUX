-- Dharti Agri Rentals Demo Seed Data
-- Note: Password values are placeholder hashes only. Replace them with real bcrypt hashes in auth setup.

-- Villages
INSERT INTO villages (name, district) VALUES
('Rampur', 'Anand'),
('Kheda', 'Kheda'),
('Borsad', 'Anand');

-- Users (1 admin, 1 manager, 3 farmers, 3 operators)
INSERT INTO users (name, email, phone, password, role) VALUES
('Admin User', 'admin@dhartiagri.com', '9000000001', '$2b$10$PLACEHOLDER_HASH_ADMIN', 'admin'),
('Manager User', 'manager@dhartiagri.com', '9000000002', '$2b$10$PLACEHOLDER_HASH_MANAGER', 'manager'),
('Ramesh Patel', 'ramesh@farmer.com', '9000000101', '$2b$10$PLACEHOLDER_HASH_FARMER1', 'farmer'),
('Suresh Desai', 'suresh@farmer.com', '9000000102', '$2b$10$PLACEHOLDER_HASH_FARMER2', 'farmer'),
('Mahesh Parmar', 'mahesh@farmer.com', '9000000103', '$2b$10$PLACEHOLDER_HASH_FARMER3', 'farmer'),
('Vikram Singh', 'vikram@operator.com', '9000000201', '$2b$10$PLACEHOLDER_HASH_OP1', 'operator'),
('Ajay Kumar', 'ajay@operator.com', '9000000202', '$2b$10$PLACEHOLDER_HASH_OP2', 'operator'),
('Deepak Yadav', 'deepak@operator.com', '9000000203', '$2b$10$PLACEHOLDER_HASH_OP3', 'operator');

-- Farmers (3 farmers from different villages)
INSERT INTO farmers (user_id, village_id, address) VALUES
(3, 1, 'Near Water Tank, Rampur'),
(4, 2, 'Main Road, Kheda'),
(5, 3, 'Temple Street, Borsad');

-- Operators (3 operators)
INSERT INTO operators (user_id, phone, status) VALUES
(6, '9000000201', 'available'),
(7, '9000000202', 'available'),
(8, '9000000203', 'available');

-- Equipment (tractors, seed drills, combine harvester, and small tools)
INSERT INTO equipment (name, equipment_type, rental_rate, rental_unit, meter_reading, status) VALUES
('Mahindra 575 DI Tractor', 'tractor', 600.00, 'hour', 1200.50, 'available'),
('John Deere 5050D Tractor', 'tractor', 700.00, 'hour', 850.00, 'available'),
('Shaktiman Seed Drill', 'seed_drill', 450.00, 'acre', 310.00, 'available'),
('National Combine Harvester', 'combine_harvester', 1800.00, 'acre', 540.25, 'available'),
('Fieldking Rotavator', 'rotavator', 500.00, 'hour', 420.00, 'available'),
('Battery Knapsack Sprayer', 'sprayer', 150.00, 'day', 0.00, 'available'),
('Kirloskar Water Pump', 'water_pump', 250.00, 'day', 110.00, 'available');

-- Sample Bookings
INSERT INTO bookings (farmer_id, village_id, equipment_type, booking_date, requested_date, area_acres, crop, request_source, status, notes) VALUES
(1, 1, 'tractor', '2026-12-20', '2026-12-27', 4.50, 'Wheat', 'phone', 'confirmed', 'Morning slot preferred'),
(2, 2, 'seed_drill', '2026-12-21', '2026-12-28', 6.00, 'Cotton', 'whatsapp', 'pending', 'Needs operator'),
(3, 3, 'combine_harvester', '2026-12-22', '2026-12-30', 8.00, 'Rice', 'walk_in', 'pending', 'Full field harvesting');

-- Sample Rainfall Records
INSERT INTO rainfall_records (village_id, rainfall_mm, recorded_date) VALUES
(1, 12.50, '2026-12-20'),
(2, 5.00, '2026-12-20'),
(3, 0.00, '2026-12-20');

-- Sample Maintenance Records
INSERT INTO maintenance (equipment_id, maintenance_type, description, meter_reading, cost, maintenance_date, next_service_hours, status) VALUES
(1, 'oil_change', 'Engine oil and filter replacement', 1180.00, 2500.00, '2026-12-10', 1400.00, 'completed'),
(4, 'blade_check', 'Harvester blade sharpening and inspection', 540.00, 1800.00, '2026-12-15', 700.00, 'pending');
