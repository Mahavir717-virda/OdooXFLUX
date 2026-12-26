import * as work from '../services/work.service.js';
import { sendError, sendSuccess } from '../utils/response.js';

const nonNegative = (v) =>
  v === undefined || v === null || (Number.isFinite(Number(v)) && Number(v) >= 0);

export async function list(req, res, next) {
  try {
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
    if (!nonNegative(req.body.start_meter) || req.body.start_meter === undefined)
      return sendError(res, 'A non-negative start_meter is required.', 400);
    return sendSuccess(
      res,
      'Work started successfully',
      await work.startWork(req.params.bookingId, req.user.id, req.body.start_meter),
      201
    );
  } catch (e) {
    next(e);
  }
}

export async function update(req, res, next) {
  try {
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
      await work.updateWork(req.params.bookingId, req.user.id, b)
    );
  } catch (e) {
    next(e);
  }
}

export async function complete(req, res, next) {
  try {
    return sendSuccess(
      res,
      'Work completed successfully',
      await work.completeWork(req.params.bookingId, req.user.id)
    );
  } catch (e) {
    next(e);
  }
}

export async function details(req, res, next) {
  try {
    const d = await work.getWorkLog(req.params.bookingId);
    return d
      ? sendSuccess(res, 'Work log fetched successfully', d)
      : sendError(res, 'Work log not found.', 404);
  } catch (e) {
    next(e);
  }
}

export async function confirm(req, res, next) {
  try {
    if (
      req.user.role === 'farmer' &&
      !(await work.farmerOwnsBooking(req.params.bookingId, req.user.id))
    )
      return sendError(res, 'You can only confirm your own booking.', 403);
    const d = await work.confirmWork(req.params.bookingId);
    return d
      ? sendSuccess(res, 'Completed work confirmed successfully', d)
      : sendError(res, 'Completed work log not found.', 404);
  } catch (e) {
    next(e);
  }
}
