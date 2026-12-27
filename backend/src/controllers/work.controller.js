import fs from 'fs';
import path from 'path';
import * as work from '../services/work.service.js';
import { sendSMS, getFarmerPhoneByBookingId } from '../services/sms.service.js';
import { sendError, sendSuccess } from '../utils/response.js';
import { parsePositiveInt } from '../utils/validate.js';

const MIME_EXT = {
  'image/jpeg': 'jpg',
  'image/jpg': 'jpg',
  'image/png': 'png',
  'image/webp': 'webp',
};

const nonNegative = (v) =>
  v === undefined || v === null || (Number.isFinite(Number(v)) && Number(v) >= 0);

async function checkWorkAccess(req, res, bookingId, { requireActiveOperator = false } = {}) {
  if (!req.user?.id || !req.user?.role) {
    sendError(res, 'Authentication required.', 401);
    return false;
  }
  if (req.user.role === 'admin' || req.user.role === 'manager') {
    return true;
  }
  if (req.user.role === 'farmer') {
    if (!(await work.farmerOwnsBooking(bookingId, req.user.id))) {
      sendError(res, 'Access denied. You can only access work for your own bookings.', 403);
      return false;
    }
    return true;
  }
  if (req.user.role === 'operator') {
    const allowed = requireActiveOperator
      ? await work.operatorHasActiveAssignment(bookingId, req.user.id)
      : await work.operatorAssignedToBooking(bookingId, req.user.id);
    if (!allowed) {
      sendError(res, 'Access denied. You can only access work assigned to you.', 403);
      return false;
    }
    return true;
  }
  sendError(res, 'Access denied. Insufficient permissions.', 403);
  return false;
}

export async function list(req, res, next) {
  try {
    if (!req.user?.id || !req.user?.role) {
      return sendError(res, 'Authentication required.', 401);
    }
    return sendSuccess(
      res,
      'Work tracking records fetched successfully',
      await work.listWorkLogs(req.user)
    );
  } catch (e) {
    next(e);
  }
}

export async function assigned(req, res, next) {
  try {
    return sendSuccess(
      res,
      'Assigned bookings fetched successfully',
      await work.assignedBookings(req.user.id)
    );
  } catch (e) {
    next(e);
  }
}

export async function start(req, res, next) {
  try {
    const bookingId = parsePositiveInt(req.params.bookingId);
    if (!bookingId) return sendError(res, 'Invalid booking ID.', 400);
    if (!nonNegative(req.body.start_meter) || req.body.start_meter === undefined)
      return sendError(res, 'A non-negative start_meter is required.', 400);
    return sendSuccess(
      res,
      'Work started successfully',
      await work.startWork(bookingId, req.user.id, req.body.start_meter),
      201
    );
  } catch (e) {
    next(e);
  }
}

export async function update(req, res, next) {
  try {
    const bookingId = parsePositiveInt(req.params.bookingId);
    if (!bookingId) return sendError(res, 'Invalid booking ID.', 400);
    const b = req.body;
    if (
      !nonNegative(b.start_meter) ||
      !nonNegative(b.end_meter) ||
      !nonNegative(b.actual_hours) ||
      !nonNegative(b.actual_area_acres)
    )
      return sendError(res, 'Meter readings, hours and area cannot be negative.', 400);
    return sendSuccess(
      res,
      'Work log updated successfully',
      await work.updateWork(bookingId, req.user.id, b)
    );
  } catch (e) {
    next(e);
  }
}

export async function complete(req, res, next) {
  try {
    const bookingId = parsePositiveInt(req.params.bookingId);
    if (!bookingId) return sendError(res, 'Invalid booking ID.', 400);
    const completed = await work.completeWork(bookingId, req.user.id);
    getFarmerPhoneByBookingId(bookingId)
      .then((phone) =>
        sendSMS(
          phone,
          `Dharti Agri Rentals: Your rental service for booking ${bookingId} has been completed. Thank you!`
        )
      )
      .catch((err) => console.error('[SMS] Work completion error:', err.message));
    return sendSuccess(res, 'Work completed successfully', completed);
  } catch (e) {
    next(e);
  }
}

export async function details(req, res, next) {
  try {
    const bookingId = parsePositiveInt(req.params.bookingId);
    if (!bookingId) return sendError(res, 'Invalid booking ID.', 400);
    if (!(await checkWorkAccess(req, res, bookingId))) return;
    const d = await work.getWorkLog(bookingId);
    return d
      ? sendSuccess(res, 'Work log fetched successfully', d)
      : sendError(res, 'Work log not found.', 404);
  } catch (e) {
    next(e);
  }
}

export async function uploadPhoto(req, res, next) {
  try {
    const bookingId = parsePositiveInt(req.params.bookingId);
    if (!bookingId) return sendError(res, 'Invalid booking ID.', 400);
    if (!(await checkWorkAccess(req, res, bookingId, { requireActiveOperator: true }))) {
      return;
    }
    const { data_url } = req.body;
    const match = typeof data_url === 'string' && data_url.match(/^data:(image\/(?:jpeg|jpg|png|webp));base64,(.+)$/);
    if (!match) {
      return sendError(res, 'Provide a valid base64 image data_url (jpeg, png, or webp).', 400);
    }
    const ext = MIME_EXT[match[1]];
    const buffer = Buffer.from(match[2], 'base64');
    if (buffer.length > 5 * 1024 * 1024) {
      return sendError(res, 'Image size must be 5 MB or smaller.', 400);
    }
    const uploadsDir = path.resolve('uploads');
    fs.mkdirSync(uploadsDir, { recursive: true });
    const fileName = `work-${bookingId}-${Date.now()}.${ext}`;
    fs.writeFileSync(path.join(uploadsDir, fileName), buffer);
    const photo_url = `/uploads/${fileName}`;
    return sendSuccess(res, 'Photo uploaded successfully', { photo_url }, 201);
  } catch (e) {
    next(e);
  }
}

export async function confirm(req, res, next) {
  try {
    const bookingId = parsePositiveInt(req.params.bookingId);
    if (!bookingId) return sendError(res, 'Invalid booking ID.', 400);
    if (!req.user?.id || !req.user?.role) {
      return sendError(res, 'Authentication required.', 401);
    }
    if (req.user.role === 'operator') {
      return sendError(res, 'Access denied. Operators cannot confirm work.', 403);
    }
    if (!(await checkWorkAccess(req, res, bookingId))) return;
    const d = await work.confirmWork(bookingId, req.user.id);
    return d
      ? sendSuccess(res, 'Completed work confirmed successfully', d)
      : sendError(res, 'Completed work log not found.', 404);
  } catch (e) {
    next(e);
  }
}
