import pool from '../config/db.js';
import {
  listNotifications,
  notifyFarmerEvent,
  processWebhookStatuses,
  retryNotification,
  verifyWebhookSignature,
} from '../services/whatsapp.service.js';
import { sendError, sendSuccess } from '../utils/response.js';

export async function list(req, res, next) {
  try {
    const rows = await listNotifications(req.query);
    return sendSuccess(res, 'Notifications fetched successfully', rows);
  } catch (err) {
    next(err);
  }
}

export async function retry(req, res, next) {
  try {
    const updated = await retryNotification(req.params.id);
    return sendSuccess(res, 'Notification retry processed', updated);
  } catch (err) {
    next(err);
  }
}

export async function sendPaymentReminder(req, res, next) {
  try {
    const invoiceId = req.params.invoiceId;
    const inv = (
      await pool.query(
        `SELECT i.id, i.booking_id, i.total_amount, i.paid_amount, i.balance_amount,
                i.due_date, i.status,
                COALESCE(b.farmer_id, tr.farmer_id) AS farmer_id,
                u.name AS farmer_name, u.phone
         FROM invoices i
         LEFT JOIN bookings b ON b.id = i.booking_id
         LEFT JOIN tool_rentals tr ON tr.id = i.tool_rental_id
         JOIN farmers f ON f.id = COALESCE(b.farmer_id, tr.farmer_id)
         JOIN users u ON u.id = f.user_id
         WHERE i.id = $1`,
        [invoiceId]
      )
    ).rows[0];

    if (!inv) return sendError(res, 'Invoice not found.', 404);
    if (!['unpaid', 'partial'].includes(inv.status) || Number(inv.balance_amount) <= 0) {
      return sendError(res, 'Only unpaid or partially paid invoices need a reminder.', 400);
    }

    const today = new Date();
    const dayKey = `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, '0')}-${String(today.getDate()).padStart(2, '0')}`;
    const dueDate = inv.due_date
      ? inv.due_date instanceof Date
        ? `${inv.due_date.getFullYear()}-${String(inv.due_date.getMonth() + 1).padStart(2, '0')}-${String(inv.due_date.getDate()).padStart(2, '0')}`
        : String(inv.due_date).slice(0, 10)
      : null;

    const result = await notifyFarmerEvent({
      eventType: 'payment_reminder',
      farmerId: inv.farmer_id,
      bookingId: inv.booking_id || null,
      invoiceId: inv.id,
      idempotencyKey: `payment_reminder:invoice:${inv.id}:${dayKey}`,
      data: {
        farmer_name: inv.farmer_name,
        phone: inv.phone,
        invoice_id: inv.id,
        balance_amount: inv.balance_amount,
        due_date: dueDate,
      },
    });

    if (result.duplicate) {
      return sendSuccess(
        res,
        'Payment reminder was already processed for this invoice today.',
        result.notification
      );
    }
    return sendSuccess(
      res,
      result.skipped
        ? 'Reminder skipped: farmer has not opted in to WhatsApp notifications.'
        : result.ok
        ? 'Payment reminder sent to WhatsApp API (awaiting delivery confirmation).'
        : 'Payment reminder failed to send; check notification status log.',
      result.notification || result
    );
  } catch (err) {
    next(err);
  }
}

export function verifyWebhook(req, res) {
  const mode = req.query['hub.mode'];
  const token = req.query['hub.verify_token'];
  const challenge = req.query['hub.challenge'];
  const expected = (process.env.WHATSAPP_VERIFY_TOKEN || '').trim();

  if (mode === 'subscribe' && expected && token === expected) {
    return res.status(200).send(challenge);
  }
  return res.status(403).send('Forbidden');
}

export async function handleWebhook(req, res, next) {
  try {
    const signature = req.headers['x-hub-signature-256'];
    if (!verifyWebhookSignature(req.rawBody, signature)) {
      return sendError(res, 'Invalid webhook signature.', 401);
    }
    const updates = await processWebhookStatuses(req.body);
    return sendSuccess(res, 'Webhook processed', { updated: updates.length, updates });
  } catch (err) {
    next(err);
  }
}
