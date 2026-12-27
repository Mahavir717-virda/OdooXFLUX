import twilio from 'twilio';
import pool from '../config/db.js';

// TODO (India Production Compliance):
// Domestic business SMS in India may require DLT registration (Entity ID),
// an approved Sender ID (Header), and approved message templates before
// production SMS delivery is guaranteed.

let warnedMissingConfig = false;

function getTwilioClient() {
  const sid = process.env.TWILIO_ACCOUNT_SID;
  const token = process.env.TWILIO_AUTH_TOKEN;
  const from = process.env.TWILIO_PHONE_NUMBER;

  if (!sid || !token || !from) {
    if (!warnedMissingConfig) {
      console.warn(
        '[SMS] Twilio is disabled: set TWILIO_ACCOUNT_SID, TWILIO_AUTH_TOKEN, and TWILIO_PHONE_NUMBER in .env.'
      );
      warnedMissingConfig = true;
    }
    return null;
  }

  return { client: twilio(sid, token), from };
}

export function normalizeIndianPhone(phone) {
  if (!phone) return null;
  const cleaned = String(phone).replace(/[^\d+]/g, '');
  if (/^\+[1-9]\d{7,14}$/.test(cleaned)) return cleaned;
  if (/^\d{10}$/.test(cleaned)) return `+91${cleaned}`;
  if (/^91\d{10}$/.test(cleaned)) return `+${cleaned}`;
  return null;
}

export async function sendSMS(phoneNumber, message) {
  if (String(process.env.SMS_ENABLED || 'false').toLowerCase() !== 'true') {
    return { sent: false, reason: 'sms_disabled' };
  }

  const to = normalizeIndianPhone(phoneNumber);
  if (!to) {
    console.warn('[SMS] Skipped: invalid or missing phone number.');
    return { sent: false, reason: 'invalid_phone' };
  }

  const config = getTwilioClient();
  if (!config) {
    return { sent: false, reason: 'twilio_not_configured' };
  }

  try {
    const result = await config.client.messages.create({
      body: message,
      from: config.from,
      to,
    });
    console.log(`[SMS] Sent successfully to ${to} (sid: ${result.sid})`);
    return { sent: true, sid: result.sid };
  } catch (err) {
    console.error(`[SMS] Failed to send to ${to}:`, err.message);
    return { sent: false, reason: err.message };
  }
}

export async function getFarmerPhoneByBookingId(bookingId) {
  const r = await pool.query(
    `SELECT u.phone
     FROM bookings b
     JOIN farmers f ON f.id = b.farmer_id
     JOIN users u ON u.id = f.user_id
     WHERE b.id = $1`,
    [bookingId]
  );
  return r.rows[0]?.phone || null;
}

export async function getFarmerPhoneByInvoiceId(invoiceId) {
  const r = await pool.query(
    `SELECT u.phone, i.booking_id
     FROM invoices i
     LEFT JOIN bookings b ON b.id = i.booking_id
     LEFT JOIN tool_rentals tr ON tr.id = i.tool_rental_id
     JOIN farmers f ON f.id = COALESCE(b.farmer_id, tr.farmer_id)
     JOIN users u ON u.id = f.user_id
     WHERE i.id = $1`,
    [invoiceId]
  );
  return r.rows[0] || null;
}
