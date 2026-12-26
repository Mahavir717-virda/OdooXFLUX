import * as b from '../services/billing.service.js';
import { sendError, sendSuccess } from '../utils/response.js';

export async function bookingInvoice(req, res, next) {
  try {
    return sendSuccess(
      res,
      'Booking invoice generated successfully',
      await b.generateBookingInvoice(req.params.bookingId, req.body),
      201
    );
  } catch (e) {
    next(e);
  }
}

export async function toolInvoice(req, res, next) {
  try {
    return sendSuccess(
      res,
      'Tool-rental invoice generated successfully',
      await b.generateToolInvoice(req.params.rentalId, req.body),
      201
    );
  } catch (e) {
    next(e);
  }
}

export async function get(req, res, next) {
  try {
    const d = await b.getInvoice(req.params.id);
    return d
      ? sendSuccess(res, 'Printable invoice fetched successfully', d)
      : sendError(res, 'Invoice not found.', 404);
  } catch (e) {
    next(e);
  }
}

export async function list(req, res, next) {
  try {
    return sendSuccess(
      res,
      'Invoices fetched successfully',
      await b.listInvoices(req.query)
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
