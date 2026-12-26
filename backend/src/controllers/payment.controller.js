import * as p from '../services/payment.service.js';
import { sendSMS, getFarmerPhoneByInvoiceId } from '../services/sms.service.js';
import { sendError, sendSuccess } from '../utils/response.js';

const METHODS = new Set(['cash', 'upi']);
const SUBSIDY = new Set(['draft', 'submitted', 'approved', 'rejected', 'disbursed']);

export async function record(req, res, next) {
  try {
    const b = req.body;
    if (
      !b.invoice_id ||
      !Number.isFinite(Number(b.amount)) ||
      Number(b.amount) <= 0 ||
      !METHODS.has(b.payment_method)
    )
      return sendError(
        res,
        'invoice_id, positive amount, and cash or upi payment_method are required.',
        400
      );
    if (b.payment_method === 'upi' && !b.transaction_id)
      return sendError(res, 'UPI payments require transaction_id.', 400);
    const result = await p.recordPayment({
      ...b,
      performed_by: req.user?.id || null,
    });
    getFarmerPhoneByInvoiceId(b.invoice_id)
      .then((info) => {
        if (!info?.phone) return;
        const bookingRef = info.booking_id ? ` Booking ID: ${info.booking_id}.` : '';
        return sendSMS(
          info.phone,
          `Dharti Agri Rentals: We received your payment of Rs. ${b.amount}.${bookingRef} Thank you!`
        );
      })
      .catch((err) => console.error('[SMS] Payment confirmation error:', err.message));
    return sendSuccess(res, 'Payment recorded successfully', result, 201);
  } catch (e) {
    next(e);
  }
}

export async function list(req, res, next) {
  try {
    return sendSuccess(
      res,
      'Payments fetched successfully',
      await p.listPayments(req.query)
    );
  } catch (e) {
    next(e);
  }
}

export async function history(req, res, next) {
  try {
    return sendSuccess(
      res,
      'Payment history fetched successfully',
      await p.paymentHistory(req.params.invoiceId)
    );
  } catch (e) {
    next(e);
  }
}

export async function createWage(req, res, next) {
  try {
    const b = req.body;
    if (!b.booking_id || !Number.isFinite(Number(b.amount)) || Number(b.amount) < 0)
      return sendError(res, 'booking_id and non-negative wage amount are required.', 400);
    return sendSuccess(
      res,
      'Operator wage recorded successfully',
      await p.createWage(b),
      201
    );
  } catch (e) {
    next(e);
  }
}

export async function wages(req, res, next) {
  try {
    return sendSuccess(
      res,
      'Operator wages fetched successfully',
      await p.listWages(req.query)
    );
  } catch (e) {
    next(e);
  }
}

export async function payWage(req, res, next) {
  try {
    const d = await p.payWage(req.params.id, req.body.payment_date);
    return d
      ? sendSuccess(res, 'Operator wage marked paid', d)
      : sendError(res, 'Pending wage not found.', 404);
  } catch (e) {
    next(e);
  }
}

export async function createSubsidy(req, res, next) {
  try {
    const b = req.body;
    if (
      !b.equipment_id ||
      !Number.isFinite(Number(b.purchase_amount)) ||
      Number(b.purchase_amount) < 0 ||
      !Number.isFinite(Number(b.subsidy_percentage ?? 40)) ||
      Number(b.subsidy_percentage ?? 40) > 100
    )
      return sendError(
        res,
        'equipment_id, non-negative purchase_amount and a 0-100 subsidy percentage are required.',
        400
      );
    return sendSuccess(
      res,
      'Subsidy claim created successfully',
      await p.createSubsidy(b),
      201
    );
  } catch (e) {
    next(e);
  }
}

export async function subsidies(req, res, next) {
  try {
    return sendSuccess(
      res,
      'Subsidy claims fetched successfully',
      await p.listSubsidies(req.query)
    );
  } catch (e) {
    next(e);
  }
}

export async function updateSubsidy(req, res, next) {
  try {
    const b = req.body;
    if (b.status && !SUBSIDY.has(b.status))
      return sendError(res, 'Invalid subsidy status.', 400);
    if (
      b.claimed_amount !== undefined &&
      (!Number.isFinite(Number(b.claimed_amount)) || Number(b.claimed_amount) < 0)
    )
      return sendError(res, 'claimed_amount cannot be negative.', 400);
    const d = await p.updateSubsidy(req.params.id, b);
    return d
      ? sendSuccess(res, 'Subsidy claim updated successfully', d)
      : sendError(res, 'Subsidy claim not found.', 404);
  } catch (e) {
    next(e);
  }
}

export async function emis(req, res, next) {
  try {
    return sendSuccess(res, 'EMIs fetched successfully', await p.listEmis(req.query));
  } catch (e) {
    next(e);
  }
}

export async function createEmi(req, res, next) {
  try {
    const b = req.body;
    if (!b.equipment_id || !Number.isFinite(Number(b.emi_amount)) || Number(b.emi_amount) <= 0 || !b.due_date) {
      return sendError(res, 'equipment_id, positive emi_amount and due_date are required.', 400);
    }
    return sendSuccess(res, 'EMI created successfully', await p.createEmi(b), 201);
  } catch (e) {
    next(e);
  }
}

export async function payEmi(req, res, next) {
  try {
    const d = await p.payEmi(req.params.id, req.body?.paid_date);
    return d
      ? sendSuccess(res, 'EMI marked paid', d)
      : sendError(res, 'Pending EMI not found.', 404);
  } catch (e) {
    next(e);
  }
}
