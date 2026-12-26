-- Migration 011: Seed symmetric village-to-village travel times
-- Safe & idempotent: resolves IDs by village name and skips existing routes.

BEGIN;

INSERT INTO village_travel_times (from_village_id, to_village_id, travel_minutes)
SELECT fv.id, tv.id, r.travel_minutes
FROM (VALUES
    ('Rampur', 'Kheda', 25),
    ('Kheda', 'Rampur', 25),
    ('Rampur', 'Borsad', 40),
    ('Borsad', 'Rampur', 40),
    ('Kheda', 'Borsad', 30),
    ('Borsad', 'Kheda', 30),
    ('Rampur', 'Upleta', 45),
    ('Upleta', 'Rampur', 45),
    ('Kheda', 'Upleta', 50),
    ('Upleta', 'Kheda', 50),
    ('Borsad', 'Upleta', 35),
    ('Upleta', 'Borsad', 35)
) AS r(from_name, to_name, travel_minutes)
JOIN villages fv ON fv.name = r.from_name
JOIN villages tv ON tv.name = r.to_name
ON CONFLICT (from_village_id, to_village_id) DO NOTHING;

COMMIT;
