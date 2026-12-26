-- Enforce at the PostgreSQL database level that newly created or updated
-- booking requested_date cannot be before today (Asia/Kolkata).
-- Existing historical rows are NOT affected unless their requested_date is updated.

CREATE OR REPLACE FUNCTION check_booking_requested_date_not_past()
RETURNS TRIGGER AS $$
DECLARE
  today_ist DATE := (CURRENT_TIMESTAMP AT TIME ZONE 'Asia/Kolkata')::date;
BEGIN
  IF NEW.requested_date < today_ist THEN
    RAISE EXCEPTION 'Requested date (%) cannot be before today (%) in Asia/Kolkata.',
      NEW.requested_date, today_ist
      USING ERRCODE = '22007';
  END IF;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS trg_booking_requested_date_not_past ON bookings;

CREATE TRIGGER trg_booking_requested_date_not_past
BEFORE INSERT OR UPDATE OF requested_date ON bookings
FOR EACH ROW
EXECUTE FUNCTION check_booking_requested_date_not_past();
