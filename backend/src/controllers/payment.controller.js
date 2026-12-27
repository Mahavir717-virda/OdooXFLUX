import * as p from '../services/payment.service.js';
import { getSettings } from '../services/settings.service.js';
import { generatePaymentReceiptPdfBuffer } from '../services/payment-receipt-pdf.service.js';
import { sendSMS, getFarmerPhoneByInvoiceId } from '../services/sms.service.js';
import { sendError, sendSuccess } from '../utils/response.js';
import { parsePositiveInt } from '../utils/validate.js';

const METHODS = new Set(['cash']);
const SUBSIDY = new Set(['draft', 'submitted', 'approved', 'rejected', 'disbursed']);

export async function record(req, res, next) {
  try {
    const b = req.body;
    const invoiceId = parsePositiveInt(b.invoice_id);
    if (
      !invoiceId ||
      !Number.isFinite(Number(b.amount)) ||
      Number(b.amount) <= 0 ||
      !METHODS.has(b.payment_method)
    )
      return sendError(
        res,
        'Valid invoice_id, positive amount, and cash payment_method are required.',
        400
      );
    const result = await p.recordPayment({
      ...b,
      invoice_id: invoiceId,
      performed_by: req.user?.id || null,
    });
    if (!result.duplicate) {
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
    }
    return sendSuccess(res, 'Payment recorded successfully', result, 201);
  } catch (e) {
    next(e);
  }
}

export async function summary(req, res, next) {
  try {
    return sendSuccess(res, 'Payment summary fetched successfully', await p.getPaymentSummary());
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

export async function details(req, res, next) {
  try {
    const id = parsePositiveInt(req.params.id);
    if (!id) return sendError(res, 'Invalid payment ID.', 400);
    const d = await p.getPaymentById(id);
    return d
      ? sendSuccess(res, 'Payment details fetched successfully', d)
      : sendError(res, 'Payment not found.', 404);
  } catch (e) {
    next(e);
  }
}

export async function receiptPdf(req, res, next) {
  try {
    const id = parsePositiveInt(req.params.id);
    if (!id) return sendError(res, 'Invalid payment ID.', 400);
    const d = await p.getPaymentById(id);
    if (!d) return sendError(res, 'Payment not found.', 404);
    const settings = await getSettings();
    const buf = await generatePaymentReceiptPdfBuffer(d, settings);
    const filename = `${d.receipt_number || `RCP-${d.id}`}.pdf`;
    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader('Content-Disposition', `attachment; filename="${filename}"`);
    res.setHeader('Content-Length', buf.length);
    return res.send(buf);
  } catch (e) {
    next(e);
  }
}

export async function verify(req, res, next) {
  try {
    const id = parsePositiveInt(req.params.id);
    if (!id) return sendError(res, 'Invalid payment ID.', 400);
    const d = await p.verifyPayment(id, req.user?.id || null, req.body?.notes || null);
    return sendSuccess(res, 'Payment verified and invoice balance updated', d);
  } catch (e) {
    next(e);
  }
}

export async function reject(req, res, next) {
  try {
    const id = parsePositiveInt(req.params.id);
    if (!id) return sendError(res, 'Invalid payment ID.', 400);
    const d = await p.rejectPayment(id, req.body || {}, req.user?.id || null);
    return sendSuccess(res, 'Pending payment rejected', d);
  } catch (e) {
    next(e);
  }
}

export async function submit(req, res, next) {
  try {
    const b = req.body;
    if (
      !b.invoice_id ||
      !Number.isFinite(Number(b.amount)) ||
      Number(b.amount) <= 0 ||
      !METHODS.has(b.payment_method)
    ) {
      return sendError(
        res,
        'invoice_id, positive amount, and cash payment_method are required.',
        400
      );
    }
    const result = await p.submitPaymentCollection({
      ...b,
      user: req.user,
    });
    return sendSuccess(
      res,
      'Payment submitted for Admin verification. Invoice balance will update after verification.',
      result,
      201
    );
  } catch (e) {
    next(e);
  }
}

export async function mySubmissions(req, res, next) {
  try {
    return sendSuccess(
      res,
      'Submitted payments fetched successfully',
      await p.listMySubmissions(req.user)
    );
  } catch (e) {
    next(e);
  }
}

export async function updateNotes(req, res, next) {
  try {
    const id = parsePositiveInt(req.params.id);
    if (!id) return sendError(res, 'Invalid payment ID.', 400);
    const d = await p.updatePaymentNotes(id, req.body?.notes ?? '');
    return sendSuccess(res, 'Payment notes updated successfully', d);
  } catch (e) {
    next(e);
  }
}

export async function reverse(req, res, next) {
  try {
    const id = parsePositiveInt(req.params.id);
    if (!id) return sendError(res, 'Invalid payment ID.', 400);
    const d = await p.reversePayment(id, req.body || {}, req.user?.id || null);
    return sendSuccess(res, 'Payment reversed and invoice balance restored', d);
  } catch (e) {
    next(e);
  }
}

export async function farmerDues(req, res, next) {
  try {
    return sendSuccess(
      res,
      'Farmer outstanding dues fetched successfully',
      await p.getFarmerDuesSummary()
    );
  } catch (e) {
    next(e);
  }
}

export async function farmerHistory(req, res, next) {
  try {
    const farmerId = parsePositiveInt(req.params.farmerId);
    if (!farmerId) return sendError(res, 'Invalid farmer ID.', 400);
    return sendSuccess(
      res,
      'Farmer payment history fetched successfully',
      await p.farmerPaymentHistory(farmerId)
    );
  } catch (e) {
    next(e);
  }
}

export async function reminderHistory(req, res, next) {
  try {
    return sendSuccess(
      res,
      'Reminder history fetched successfully',
      await p.listReminderHistory()
    );
  } catch (e) {
    next(e);
  }
}

export async function createReminderLog(req, res, next) {
  try {
    const b = req.body;
    if (!b.invoice_id || !b.farmer_id) {
      return sendError(res, 'invoice_id and farmer_id are required.', 400);
    }
    const d = await p.logReminder({
      ...b,
      sent_by: req.user?.id || null,
    });
    return sendSuccess(res, 'Payment reminder logged successfully', d, 201);
  } catch (e) {
    next(e);
  }
}

export async function history(req, res, next) {
  try {
    const invoiceId = parsePositiveInt(req.params.invoiceId);
    if (!invoiceId) return sendError(res, 'Invalid invoice ID.', 400);
    return sendSuccess(
      res,
      'Payment history fetched successfully',
      await p.paymentHistory(invoiceId)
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
    const id = parsePositiveInt(req.params.id);
    if (!id) return sendError(res, 'Invalid wage ID.', 400);
    const d = await p.payWage(id, req.body.payment_date);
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
    const id = parsePositiveInt(req.params.id);
    if (!id) return sendError(res, 'Invalid subsidy ID.', 400);
    const b = req.body;
    if (b.status && !SUBSIDY.has(b.status))
      return sendError(res, 'Invalid subsidy status.', 400);
    if (
      b.claimed_amount !== undefined &&
      (!Number.isFinite(Number(b.claimed_amount)) || Number(b.claimed_amount) < 0)
    )
      return sendError(res, 'claimed_amount cannot be negative.', 400);
    const d = await p.updateSubsidy(id, b);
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
    const id = parsePositiveInt(req.params.id);
    if (!id) return sendError(res, 'Invalid EMI ID.', 400);
    const d = await p.payEmi(id, req.body?.paid_date);
    return d
      ? sendSuccess(res, 'EMI marked paid', d)
      : sendError(res, 'Pending EMI not found.', 404);
  } catch (e) {
    next(e);
  }
}
