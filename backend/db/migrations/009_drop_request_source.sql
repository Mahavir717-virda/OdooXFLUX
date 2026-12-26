-- Remove request_source column from bookings table
ALTER TABLE bookings DROP COLUMN IF EXISTS request_source;
