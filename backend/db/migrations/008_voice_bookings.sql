-- Migration 008: Support AI Voice Assistant bookings ('voice' source, CallSid idempotency, transcript)
-- All statements are idempotent (safe to re-run).

DO $$
BEGIN
  IF EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'bookings_request_source_check'
  ) THEN
    ALTER TABLE bookings DROP CONSTRAINT bookings_request_source_check;
  END IF;

  ALTER TABLE bookings
    ADD CONSTRAINT bookings_request_source_check
    CHECK (request_source IN ('phone', 'missed_call', 'whatsapp', 'walk_in', 'voice'));
END $$;

ALTER TABLE bookings ADD COLUMN IF NOT EXISTS voice_call_sid VARCHAR(64);
ALTER TABLE bookings ADD COLUMN IF NOT EXISTS voice_transcript TEXT;

CREATE UNIQUE INDEX IF NOT EXISTS idx_bookings_voice_call_sid_unique
  ON bookings (voice_call_sid)
  WHERE voice_call_sid IS NOT NULL;
