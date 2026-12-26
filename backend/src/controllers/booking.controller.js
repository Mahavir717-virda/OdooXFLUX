import * as bookings from '../services/booking.service.js';
import { sendSMS, getFarmerPhoneByBookingId } from '../services/sms.service.js';
import { sendError, sendSuccess } from '../utils/response.js';

const CROPS = new Set(['soybean', 'wheat']);
const SOURCES = new Set(['phone', 'missed_call', 'whatsapp', 'walk_in', 'voice']);
const STATUSES = new Set(['pending', 'confirmed', 'assigned', 'in_progress', 'completed', 'cancelled']);

function validate(body, creating = false) {
  if (creating && (!body.farmer_id || !body.equipment_type || !body.requested_date))
    return 'farmer_id, equipment_type and requested_date are required.';
  if (body.crop && !CROPS.has(String(body.crop).toLowerCase()))
    return 'crop must be soybean or wheat.';
  if (body.request_source && !SOURCES.has(body.redquest_source))
    return 'Invalid request_source.';
  if (body.status && !STATUSES.has(body.status))
    return 'Invalid booking status.';
  if (
    body.area_acres !== undefined &&
    (Number.isNaN(Number(body.area_acres)) || Number(body.area_acres) < 0)
  )
    return 'area_acres must be a non-negative number.';
  return null;
}

export async function createBulk(req, res, next) {
  try {
    const { farmer_ids, equipment_type, requested_date } = req.body;
    if (!Array.isArray(farmer_ids) || farmer_ids.length === 0) {
      return sendError(res, 'farmer_ids array is required and cannot be empty.', 400);
    }
    if (!equipment_type || !requested_date) {
      return sendError(res, 'equipment_type and requested_date are required.', 400);
    }
    const err = validate({ ...req.body, farmer_id: farmer_ids[0] }, true);
    if (err) return sendError(res, err, 400);
    const created = await bookings.createBulkBookings({
      ...req.body,
      crop: req.body.crop?.toLowerCase(),
    });
    return sendSuccess(
      res,
      `${created.length} group bookings created successfully`,
      created,
      201
    );
  } catch (e) {
    next(e);
  }
}

export async function create(req, res, next) {
  try {
    const error = validate(req.body, true);
    if (error) return sendError(res, error, 400);
    if (
      req.user?.role === 'farmer' &&
      !(await bookings.farmerOwnsProfile(req.body.farmer_id, req.user.id))
    ) {
      return sendError(res, 'Access denied. You can only create bookings for your own profile.', 403);
    }
    const booking = await bookings.createBooking({
      ...req.body,
      crop: req.body.crop?.toLowerCase(),
    });
    getFarmerPhoneByBookingId(booking.id)
      .then((phone) =>
        sendSMS(
          phone,
          `Dharti Agri Rentals: Your booking has been confirmed. Booking ID: ${booking.id}. Date: ${booking.requested_date}. Thank you!`
        )
      )
      .catch((err) => console.error('[SMS] Booking create error:', err.message));
    return sendSuccess(res, 'Booking created successfully', booking, 201);
  } catch (e) {
    next(e);
  }
}

export async function list(req, res, next) {
  try {
    const filters = { ...req.query };
    if (req.user?.role === 'farmer') {
      filters.farmer_user_id = req.user.id;
    } else if (req.user?.role === 'operator') {
      filters.operator_user_id = req.user.id;
    }
    return sendSuccess(
      res,
      'Bookings fetched successfully',
      await bookings.listBookings(filters)
    );
  } catch (e) {
    next(e);
  }
}

export async function getById(req, res, next) {
  try {
    const booking = await bookings.getBookingById(req.params.id);
    if (!booking) return sendError(res, 'Booking not found.', 404);

    if (req.user?.role === 'farmer' && booking.farmer_user_id !== req.user.id) {
      return sendError(res, 'Access denied. You can only view your own bookings.', 403);
    }
    if (
      req.user?.role === 'operator' &&
      !booking.assignments.some((a) => a.operator_user_id === req.user.id && a.status !== 'cancelled')
    ) {
      return sendError(res, 'Access denied. You can only view bookings assigned to you.', 403);
    }

    return sendSuccess(res, 'Booking fetched successfully', booking);
  } catch (e) {
    next(e);
  }
}

export async function update(req, res, next) {
  try {
    const error = validate(req.body);
    if (error) return sendError(res, error, 400);
    if (req.body.status === 'cancelled')
      return sendError(res, 'Use the cancellation endpoint so active assignments are released.', 400);

    const existing = await bookings.getBookingById(req.params.id);
    if (!existing) return sendError(res, 'Booking not found.', 404);
    if (req.user?.role === 'farmer' && existing.farmer_user_id !== req.user.id) {
      return sendError(res, 'Access denied. You can only update your own bookings.', 403);
    }

    const booking = await bookings.updateBooking(req.params.id, {
      ...req.body,
      crop: req.body.crop?.toLowerCase(),
    });
    if (booking && req.body.requested_date && String(req.body.requested_date) !== String(existing.requested_date).slice(0, 10)) {
      sendSMS(
        existing.farmer_phone,
        `Dharti Agri Rentals: Your booking ${booking.id} has been rescheduled to ${booking.requested_date}. Contact our team for details.`
      ).catch((err) => console.error('[SMS] Booking reschedule error:', err.message));
    }
    return booking
      ? sendSuccess(res, 'Booking updated successfully', booking)
      : sendError(res, 'Booking not found or cannot be updated.', 404);
  } catch (e) {
    next(e);
  }
}

export async function cancel(req, res, next) {
  try {
    const existing = await bookings.getBookingById(req.params.id);
    if (!existing) return sendError(res, 'Booking not found.', 404);
    if (req.user?.role === 'farmer' && existing.farmer_user_id !== req.user.id) {
      return sendError(res, 'Access denied. You can only cancel your own bookings.', 403);
    }

    const booking = await bookings.cancelBooking(req.params.id);
    return booking
      ? sendSuccess(res, 'Booking cancelled successfully', booking)
      : sendError(res, 'Booking not found.', 404);
  } catch (e) {
    next(e);
  }
}

export async function pending(req, res, next) {
  try {
    return sendSuccess(
      res,
      'Pending bookings in transparent chronological order',
      await bookings.getPendingBookings()
    );
  } catch (e) {
    next(e);
  }
}

export async function priority(req, res, next) {
  try {
    if (
      typeof req.body.priority_approved !== 'boolean' ||
      (req.body.priority_approved && !req.body.priority_reason)
    )
      return sendError(res, 'priority_approved and a reason for approved priority are required.', 400);
    const booking = await bookings.setBookingPriority(req.params.id, {
      ...req.body,
      approved_by: req.user.userId || req.user.id,
    });
    return booking
      ? sendSuccess(res, 'Booking priority record updated', booking)
      : sendError(res, 'Booking not found.', 404);
  } catch (e) {
    next(e);
  }
}
