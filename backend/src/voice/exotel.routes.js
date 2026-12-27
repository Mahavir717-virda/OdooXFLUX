import crypto from 'crypto';
import { Router } from 'express';
import { authMiddleware } from '../middleware/auth.middleware.js';
import { allowRoles } from '../middleware/role.middleware.js';
import { normalizeIndianPhone } from '../services/sms.service.js';
import { sendError, sendSuccess } from '../utils/response.js';
import { parsePositiveInt } from '../utils/validate.js';
import {
  ALLOWED_PURPOSES,
  isWithinCallingHoursIST,
  loadBookingCallData,
  loadPaymentReminderData,
  savePendingCallContext,
} from './exotel.purposes.js';
import {
  buildExotelStreamUrl,
  getExotelConfig,
  getExotelReadiness,
  initiateExotelCall,
} from './exotel.service.js';

const router = Router();

function verifyWebhookToken(req, res, next) {
  const expected = getExotelConfig().webhookToken;
  if (!expected) return next();
  const actual = req.query?.token || req.headers['x-exotel-token'] || '';
  const a = Buffer.from(String(expected));
  const b = Buffer.from(String(actual));
  if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) {
    return res.status(401).json({ error: 'Unauthorized Exotel webhook request.' });
  }
  return next();
}

/**
 * Dynamic URL endpoint for Exotel Voicebot Applet (GET or POST).
 * Configure your Exotel Voicebot applet URL to:
 *   https://<PUBLIC_BASE_URL>/api/v1/voice/exotel/voicebot-url
 */
function handleVoicebotUrl(req, res) {
  try {
    const rawPhone =
      req.query?.From ||
      req.query?.CallFrom ||
      req.body?.From ||
      req.body?.CallFrom ||
      null;
    const phone = normalizeIndianPhone(rawPhone);
    const url = buildExotelStreamUrl({ phone });
    return res.json({ url });
  } catch (err) {
    return res.status(err.statusCode || 500).json({ error: err.message });
  }
}

router.get('/voicebot-url', verifyWebhookToken, handleVoicebotUrl);
router.post('/voicebot-url', verifyWebhookToken, handleVoicebotUrl);

/**
 * Exotel StatusCallback webhook (receives call completion/failure logs).
 */
router.post('/status', verifyWebhookToken, (req, res) => {
  const callSid = req.body?.CallSid || req.body?.call_sid || 'unknown';
  const status = req.body?.CallStatus || req.body?.Status || req.body?.status || 'unknown';
  const duration = req.body?.DialCallDuration || req.body?.Duration || req.body?.duration || 0;
  console.log(`[Exotel Voice] Status callback: Sid=${callSid} Status=${status} Duration=${duration}s`);
  return res.status(200).json({ ok: true });
});

/**
 * Protected health/readiness check (never exposes actual credentials).
 */
router.get('/health', authMiddleware, allowRoles('admin', 'manager'), (_req, res) => {
  return sendSuccess(res, 'Exotel voice readiness checked', getExotelReadiness());
});

function ensureCallingHours(req, res) {
  if (req.body?.allow_any_time === true) return true;
  if (!isWithinCallingHoursIST()) {
    sendError(
      res,
      'Automated calls are allowed between 9:00 AM and 8:00 PM IST. Pass allow_any_time: true to override for testing.',
      400
    );
    return false;
  }
  return true;
}

/**
 * Protected endpoint to place an outbound AI Hindi booking call via Exotel.
 * Body: { phone: "9876543210", purpose?: "booking" }
 */
router.post('/call', authMiddleware, allowRoles('admin', 'manager'), async (req, res, next) => {
  try {
    const phone = req.body?.phone;
    if (!phone) {
      return sendError(res, 'Farmer phone number is required.', 400);
    }
    const purpose = String(req.body?.purpose || 'booking').trim().toLowerCase();
    if (!ALLOWED_PURPOSES.has(purpose)) {
      return sendError(res, 'Invalid call purpose.', 400);
    }
    const customParams = {};
    if (purpose !== 'booking') {
      const refId = savePendingCallContext({
        purpose,
        phone,
        data: { message: req.body?.message || null },
        performed_by: req.user?.id || null,
      });
      customParams.ref = refId;
    } else if (req.body?.farmer_id) {
      customParams.farmer_id = req.body.farmer_id;
    }
    const result = await initiateExotelCall({ toPhone: phone, customParams });
    return sendSuccess(res, 'Exotel AI booking call initiated', { ...result, purpose }, 201);
  } catch (err) {
    next(err);
  }
});

/**
 * Outbound AI Hindi Payment Due Reminder call (cash-only reminder).
 * Body: { invoice_id } OR { farmer_id }
 */
router.post('/call/payment-reminder', authMiddleware, allowRoles('admin', 'manager'), async (req, res, next) => {
  try {
    if (!ensureCallingHours(req, res)) return;
    const invoiceId = parsePositiveInt(req.body?.invoice_id);
    const farmerId = parsePositiveInt(req.body?.farmer_id);
    if (!invoiceId && !farmerId) {
      return sendError(res, 'Provide invoice_id or farmer_id.', 400);
    }
    const data = await loadPaymentReminderData({ invoiceId, farmerId });
    if (!data) {
      return sendError(res, 'No pending unpaid invoice found for this reminder.', 404);
    }
    if (Number(data.balance_amount) <= 0) {
      return sendError(res, 'This invoice is already fully paid.', 400);
    }
    const phone = req.body?.phone || data.farmer_phone;
    if (!phone) {
      return sendError(res, 'Farmer phone number is missing.', 400);
    }
    const refId = savePendingCallContext({
      purpose: 'payment_reminder',
      phone,
      data,
      performed_by: req.user?.id || null,
    });
    const result = await initiateExotelCall({ toPhone: phone, customParams: { ref: refId } });
    return sendSuccess(
      res,
      `Payment reminder AI call initiated for ${data.farmer_name} (₹${data.balance_amount} due).`,
      { ...result, purpose: 'payment_reminder', invoice_id: data.invoice_id, balance_amount: data.balance_amount },
      201
    );
  } catch (err) {
    next(err);
  }
});

/**
 * Outbound AI Hindi Booking / Assignment Update call.
 * Body: { booking_id }
 */
router.post('/call/booking-update', authMiddleware, allowRoles('admin', 'manager'), async (req, res, next) => {
  try {
    if (!ensureCallingHours(req, res)) return;
    const bookingId = parsePositiveInt(req.body?.booking_id);
    if (!bookingId) return sendError(res, 'Valid booking_id is required.', 400);
    const data = await loadBookingCallData(bookingId);
    if (!data) return sendError(res, 'Booking not found.', 404);
    const phone = req.body?.phone || data.farmer_phone;
    if (!phone) return sendError(res, 'Farmer phone number is missing.', 400);
    const refId = savePendingCallContext({
      purpose: 'booking_update',
      phone,
      data,
      performed_by: req.user?.id || null,
    });
    const result = await initiateExotelCall({ toPhone: phone, customParams: { ref: refId } });
    return sendSuccess(
      res,
      `Booking update AI call initiated for ${data.farmer_name} (Booking #${bookingId}).`,
      { ...result, purpose: 'booking_update', booking_id: bookingId },
      201
    );
  } catch (err) {
    next(err);
  }
});

/**
 * Outbound AI Hindi Work Completion Confirmation call.
 * Marks work_logs.farmer_confirmed = TRUE when the farmer confirms.
 * Body: { booking_id }
 */
router.post('/call/work-confirm', authMiddleware, allowRoles('admin', 'manager'), async (req, res, next) => {
  try {
    if (!ensureCallingHours(req, res)) return;
    const bookingId = parsePositiveInt(req.body?.booking_id);
    if (!bookingId) return sendError(res, 'Valid booking_id is required.', 400);
    const data = await loadBookingCallData(bookingId);
    if (!data) return sendError(res, 'Booking not found.', 404);
    if (!data.completed_at) {
      return sendError(res, 'Work must be completed before calling for confirmation.', 400);
    }
    const phone = req.body?.phone || data.farmer_phone;
    if (!phone) return sendError(res, 'Farmer phone number is missing.', 400);
    const refId = savePendingCallContext({
      purpose: 'work_confirm',
      phone,
      data,
      performed_by: req.user?.id || null,
    });
    const result = await initiateExotelCall({ toPhone: phone, customParams: { ref: refId } });
    return sendSuccess(
      res,
      `Work confirmation AI call initiated for ${data.farmer_name} (Booking #${bookingId}).`,
      { ...result, purpose: 'work_confirm', booking_id: bookingId },
      201
    );
  } catch (err) {
    next(err);
  }
});

/**
 * Outbound custom Hindi announcement call.
 * Body: { phone, message }
 */
router.post('/call/announcement', authMiddleware, allowRoles('admin', 'manager'), async (req, res, next) => {
  try {
    if (!ensureCallingHours(req, res)) return;
    const phone = req.body?.phone;
    const message = String(req.body?.message || '').trim();
    if (!phone || message.length < 5) {
      return sendError(res, 'Valid phone and announcement message (min 5 chars) are required.', 400);
    }
    const refId = savePendingCallContext({
      purpose: 'announcement',
      phone,
      data: { message: message.slice(0, 600), farmer_name: req.body?.farmer_name || null },
      performed_by: req.user?.id || null,
    });
    const result = await initiateExotelCall({ toPhone: phone, customParams: { ref: refId } });
    return sendSuccess(
      res,
      'Announcement AI call initiated.',
      { ...result, purpose: 'announcement' },
      201
    );
  } catch (err) {
    next(err);
  }
});

export default router;
