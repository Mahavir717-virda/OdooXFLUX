import * as b from '../services/billing.service.js';
import { getSettings } from '../services/settings.service.js';
import { generateInvoicePdfBuffer } from '../services/invoice-pdf.service.js';
import { sendError, sendSuccess } from '../utils/response.js';
import { parsePositiveInt } from '../utils/validate.js';

export async function bookingInvoice(req, res, next) {
  try {
    const bookingId = parsePositiveInt(req.params.bookingId);
    if (!bookingId) return sendError(res, 'Invalid booking ID.', 400);
    return sendSuccess(
      res,
      'Booking invoice generated successfully',
      await b.generateBookingInvoice(bookingId, {
        ...req.body,
        performed_by: req.user?.id || null,
      }),
      201
    );
  } catch (e) {
    next(e);
  }
}

export async function toolInvoice(req, res, next) {
  try {
    const rentalId = parsePositiveInt(req.params.rentalId);
    if (!rentalId) return sendError(res, 'Invalid tool rental ID.', 400);
    return sendSuccess(
      res,
      'Tool-rental invoice generated successfully',
      await b.generateToolInvoice(rentalId, {
        ...req.body,
        performed_by: req.user?.id || null,
      }),
      201
    );
  } catch (e) {
    next(e);
  }
}

export async function get(req, res, next) {
  try {
    const id = parsePositiveInt(req.params.id);
    if (!id) return sendError(res, 'Invalid invoice ID.', 400);
    const d = await b.getInvoice(id, req.user);
    return d
      ? sendSuccess(res, 'Invoice fetched successfully', d)
      : sendError(res, 'Invoice not found.', 404);
  } catch (e) {
    next(e);
  }
}

export async function downloadPdf(req, res, next) {
  try {
    const id = parsePositiveInt(req.params.id);
    if (!id) return sendError(res, 'Invalid invoice ID.', 400);
    const d = await b.getInvoice(id, req.user);
    if (!d) return sendError(res, 'Invoice not found.', 404);
    const settings = await getSettings();
    const pdfBuffer = await generateInvoicePdfBuffer(d, settings);
    const filename = `${d.invoice_number || `INV-${d.id}`}.pdf`;
    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader('Content-Disposition', `attachment; filename="${filename}"`);
    res.setHeader('Content-Length', pdfBuffer.length);
    return res.send(pdfBuffer);
  } catch (e) {
    next(e);
  }
}

export async function list(req, res, next) {
  try {
    return sendSuccess(
      res,
      'Invoices fetched successfully',
      await b.listInvoices(req.query, req.user)
    );
  } catch (e) {
    next(e);
  }
}

export async function summary(req, res, next) {
  try {
    return sendSuccess(
      res,
      'Invoice summary fetched successfully',
      await b.getInvoiceSummary(req.query, req.user)
    );
  } catch (e) {
    next(e);
  }
}

export async function updateDraft(req, res, next) {
  try {
    const id = parsePositiveInt(req.params.id);
    if (!id) return sendError(res, 'Invalid invoice ID.', 400);
    return sendSuccess(
      res,
      'Draft invoice updated successfully',
      await b.updateDraftInvoice(id, req.body, req.user?.id || null)
    );
  } catch (e) {
    next(e);
  }
}

export async function finalize(req, res, next) {
  try {
    const id = parsePositiveInt(req.params.id);
    if (!id) return sendError(res, 'Invalid invoice ID.', 400);
    return sendSuccess(
      res,
      'Invoice finalized successfully',
      await b.finalizeInvoice(id, req.user?.id || null)
    );
  } catch (e) {
    next(e);
  }
}

export async function adjust(req, res, next) {
  try {
    const id = parsePositiveInt(req.params.id);
    if (!id) return sendError(res, 'Invalid invoice ID.', 400);
    if (
      req.body?.additional_charges !== undefined &&
      (!Number.isFinite(Number(req.body.additional_charges)) || Number(req.body.additional_charges) < 0)
    ) {
      return sendError(res, 'additional_charges cannot be negative.', 400);
    }
    if (
      req.body?.deductions_amount !== undefined &&
      (!Number.isFinite(Number(req.body.deductions_amount)) || Number(req.body.deductions_amount) < 0)
    ) {
      return sendError(res, 'deductions_amount cannot be negative.', 400);
    }
    return sendSuccess(
      res,
      'Invoice adjusted successfully',
      await b.adjustInvoice(id, req.body, req.user?.id || null)
    );
  } catch (e) {
    next(e);
  }
}

export async function cancel(req, res, next) {
  try {
    const id = parsePositiveInt(req.params.id);
    if (!id) return sendError(res, 'Invalid invoice ID.', 400);
    return sendSuccess(
      res,
      'Invoice cancelled successfully',
      await b.cancelInvoice(id, req.body, req.user?.id || null)
    );
  } catch (e) {
    next(e);
  }
}

export async function dues(req, res, next) {
  try {
    return sendSuccess(
      res,
      'Outstanding farmer dues fetched successfully',
      await b.outstandingDues()
    );
  } catch (e) {
    next(e);
  }
}

export async function reminders(req, res, next) {
  try {
    return sendSuccess(
      res,
      'Payment reminders fetched successfully',
      await b.reminders()
    );
  } catch (e) {
    next(e);
  }
}
