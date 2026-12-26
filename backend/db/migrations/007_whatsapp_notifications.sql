-- Migration 007: WhatsApp Cloud API notifications and explicit farmer consent.
-- All statements are idempotent (safe to re-run without dropping data).

-- 1. Farmer WhatsApp opt-in consent and language preference.
-- Default is FALSE so registering a phone number never implies consent.
ALTER TABLE farmers ADD COLUMN IF NOT EXISTS whatsapp_opt_in BOOLEAN NOT NULL DEFAULT FALSE;
ALTER TABLE farmers ADD COLUMN IF NOT EXISTS whatsapp_opt_in_at TIMESTAMP;
ALTER TABLE farmers ADD COLUMN IF NOT EXISTS preferred_language VARCHAR(5) NOT NULL DEFAULT 'hi';

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'farmers_preferred_language_check'
  ) THEN
    ALTER TABLE farmers
      ADD CONSTRAINT farmers_preferred_language_check
      CHECK (preferred_language IN ('hi', 'en'));
  END IF;
END $$;

-- 2. Notification log & delivery-status tracking table.
CREATE TABLE IF NOT EXISTS notifications (
  id SERIAL PRIMARY KEY,
  farmer_id INT REFERENCES farmers(id) ON DELETE SET NULL,
  booking_id INT REFERENCES bookings(id) ON DELETE SET NULL,
  invoice_id INT REFERENCES invoices(id) ON DELETE SET NULL,
  maintenance_id INT REFERENCES maintenance(id) ON DELETE SET NULL,
  channel VARCHAR(20) NOT NULL DEFAULT 'whatsapp'
    CHECK (channel IN ('whatsapp', 'in_app')),
  event_type VARCHAR(50) NOT NULL
    CHECK (event_type IN (
      'booking_confirmation',
      'equipment_assignment',
      'booking_change',
      'work_completion',
      'invoice_generated',
      'payment_reminder',
      'machine_breakdown'
    )),
  template_name VARCHAR(100),
  language_code VARCHAR(10) NOT NULL DEFAULT 'hi',
  recipient_phone VARCHAR(20),
  message_text TEXT,
  template_params JSONB NOT NULL DEFAULT '[]'::jsonb,
  idempotency_key VARCHAR(200) NOT NULL UNIQUE,
  status VARCHAR(20) NOT NULL DEFAULT 'pending'
    CHECK (status IN ('pending', 'skipped', 'sent', 'delivered', 'read', 'failed')),
  provider_message_id VARCHAR(150),
  attempts INT NOT NULL DEFAULT 0,
  max_attempts INT NOT NULL DEFAULT 3,
  error_code VARCHAR(50),
  error_message TEXT,
  is_permanent_error BOOLEAN NOT NULL DEFAULT FALSE,
  sent_at TIMESTAMP,
  delivered_at TIMESTAMP,
  read_at TIMESTAMP,
  failed_at TIMESTAMP,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX IF NOT EXISTS idx_notifications_provider_msg_id
  ON notifications (provider_message_id)
  WHERE provider_message_id IS NOT NULL;

CREATE INDEX IF NOT EXISTS idx_notifications_status
  ON notifications (status);

CREATE INDEX IF NOT EXISTS idx_notifications_farmer_id
  ON notifications (farmer_id);

CREATE INDEX IF NOT EXISTS idx_notifications_created_at
  ON notifications (created_at DESC);
