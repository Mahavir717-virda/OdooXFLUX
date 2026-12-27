import * as bookings from '../services/booking.service.js';
import { sendSMS, getFarmerPhoneByBookingId } from '../services/sms.service.js';
import {
  RENTAL_CATALOG,
  RENTAL_BY_TYPE,
  convertBighaToAcres,
  getTodayIST,
  isPastDateIST,
  normalizeCrop,
} from '../config/rentalCatalog.js';
import { sendError, sendSuccess } from '../utils/response.js';
import { isValidDateStr, parsePositiveInt } from '../utils/validate.js';

export function catalog(req, res) {
  return sendSuccess(res, 'Rental catalog fetched successfully', {
    items: RENTAL_CATALOG,
    today_ist: getTodayIST(),
    bigha_to_acres_factor: 0.625,
  });
}

const CROPS = new Set(['soybean', 'wheat']);
const SOURCES = new Set(['phone', 'missed_call', 'whatsapp', 'walk_in', 'voice']);
const STATUSES = new Set(['pending', 'confirmed', 'assigned', 'in_progress', 'completed', 'cancelled']);

function validate(body, creating = false) {
  if (creating && (!body.farmer_id || !body.equipment_type || !body.requested_date))
    return 'farmer_id, equipment_type and requested_date are required.';
  if (body.crop && !CROPS.has(String(body.crop).toLowerCase()))
    return 'crop must be soybean or wheat.';
  if (body.request_source && !SOURCES.has(body.request_source))
    return 'Invalid request_source.';
  if (body.status && !STATUSES.has(body.status))
    return 'Invalid booking status.';
  if (body.requested_date && !isValidDateStr(String(body.requested_date)))
    return 'requested_date must be a valid date in YYYY-MM-DD format.';
  if (
    body.area_acres !== undefined &&
    body.area_acres !== null &&
    body.area_acres !== '' &&
    (!Number.isFinite(Number(body.area_acres)) || Number(body.area_acres) <= 0 || Number(body.area_acres) > 5000)
  )
    return 'area_acres must be a positive number up to 5000.';
  if (body.village_id !== undefined && body.village_id !== null && body.village_id !== '' && !parsePositiveInt(body.village_id))
    return 'village_id must be a valid positive integer.';
  return null;
}

export async function createBulk(req, res, next) {
  try {
    const { farmer_ids, equipment_type, requested_date } = req.body;
    if (!Array.isArray(farmer_ids) || farmer_ids.length === 0) {
      return sendError(res, 'farmer_ids array is required and cannot be empty.', 400);
    }
    const cleanFarmerIds = [...new Set(farmer_ids.map(parsePositiveInt))];
    if (cleanFarmerIds.some((id) => !id)) {
      return sendError(res, 'All farmer_ids must be valid positive integers.', 400);
    }
    if (!equipment_type || !requested_date) {
      return sendError(res, 'equipment_type and requested_date are required.', 400);
    }
    const eqType = String(equipment_type).toLowerCase();
    if (!RENTAL_BY_TYPE[eqType] && !['straw_reaper', 'rotavator'].includes(eqType)) {
      return sendError(res, `Invalid rental category: ${eqType}.`, 400);
    }
    const err = validate({ ...req.body, farmer_id: cleanFarmerIds[0], equipment_type: eqType }, true);
    if (err) return sendError(res, err, 400);
    if (isPastDateIST(requested_date)) {
      return sendError(
        res,
        `Requested date cannot be in the past. Earliest allowed date is ${getTodayIST()}.`,
        400
      );
    }
    const created = await bookings.createBulkBookings({
      ...req.body,
      farmer_ids: cleanFarmerIds,
      equipment_type: eqType,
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
    const body = req.body;
    const requestedTypes = Array.isArray(body.equipment_types) && body.equipment_types.length
      ? [...new Set(body.equipment_types.map((t) => String(t).toLowerCase()))]
      : body.equipment_type
        ? [String(body.equipment_type).toLowerCase()]
        : [];

    if (!requestedTypes.length) {
      return sendError(res, 'Please select at least one rental option.', 400);
    }

    for (const eqType of requestedTypes) {
      if (!RENTAL_BY_TYPE[eqType] && !['straw_reaper', 'rotavator'].includes(eqType)) {
        return sendError(res, `Invalid rental category: ${eqType}.`, 400);
      }
    }

    const normalizedCrop = body.crop ? normalizeCrop(body.crop) : null;
    if (body.crop && !normalizedCrop) {
      return sendError(res, 'crop must be Wheat or Soyabean.', 400);
    }

    let resolvedFarmerId = body.farmer_id;
    if (req.user?.role === 'farmer') {
      resolvedFarmerId = await bookings.getFarmerIdByUserId(req.user.id);
      if (!resolvedFarmerId) {
        return sendError(res, 'Farmer profile not found for this account.', 404);
      }
    }

    const error = validate(
      {
        ...body,
        farmer_id: resolvedFarmerId,
        equipment_type: requestedTypes[0],
        crop: normalizedCrop || body.crop,
      },
      true
    );
    if (error) return sendError(res, error, 400);

    // Global Asia/Kolkata past-date validation
    if (isPastDateIST(body.requested_date)) {
      return sendError(
        res,
        `Requested date cannot be in the past. Earliest allowed date is ${getTodayIST()}.`,
        400
      );
    }

    // Mandatory backend conversion: Bighas -> Acres (1 Bigha = 0.625 Acres)
    let areaAcres = body.area_acres !== undefined && body.area_acres !== '' ? Number(body.area_acres) : undefined;
    if (body.area_unit && body.area_value !== undefined) {
      const val = Number(body.area_value);
      if (!Number.isFinite(val) || val <= 0) {
        return sendError(res, 'Area must be a positive number greater than zero.', 400);
      }
      const unit = String(body.area_unit).toLowerCase();
      if (unit === 'bigha' || unit === 'bighas') {
        areaAcres = convertBighaToAcres(val);
      } else if (unit === 'acre' || unit === 'acres') {
        areaAcres = Number(val.toFixed(2));
      } else {
        return sendError(res, 'area_unit must be acres or bighas.', 400);
      }
    }

    const booking = await bookings.createBooking({
      ...body,
      farmer_id: resolvedFarmerId,
      equipment_type: requestedTypes[0],
      equipment_types: requestedTypes,
      area_acres: areaAcres,
      crop: normalizedCrop || 'soybean',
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
    const id = parsePositiveInt(req.params.id);
    if (!id) return sendError(res, 'Invalid booking ID.', 400);
    const booking = await bookings.getBookingById(id);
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
    const id = parsePositiveInt(req.params.id);
    if (!id) return sendError(res, 'Invalid booking ID.', 400);
    const error = validate(req.body);
    if (error) return sendError(res, error, 400);
    if (req.body.requested_date && isPastDateIST(req.body.requested_date)) {
      return sendError(
        res,
        `Requested date cannot be in the past. Earliest allowed date is ${getTodayIST()}.`,
        400
      );
    }
    if (req.body.status === 'cancelled')
      return sendError(res, 'Use the cancellation endpoint so active assignments are released.', 400);

    const existing = await bookings.getBookingById(id);
    if (!existing) return sendError(res, 'Booking not found.', 404);
    if (req.user?.role === 'farmer' && existing.farmer_user_id !== req.user.id) {
      return sendError(res, 'Access denied. You can only update your own bookings.', 403);
    }

    const requestedTypes = Array.isArray(req.body.equipment_types) && req.body.equipment_types.length
      ? [...new Set(req.body.equipment_types.map((t) => String(t).toLowerCase()))]
      : req.body.equipment_type
        ? [String(req.body.equipment_type).toLowerCase()]
        : undefined;

    if (requestedTypes) {
      for (const eqType of requestedTypes) {
        if (!RENTAL_BY_TYPE[eqType] && !['straw_reaper', 'rotavator'].includes(eqType)) {
          return sendError(res, `Invalid rental category: ${eqType}.`, 400);
        }
      }
    }

    const booking = await bookings.updateBooking(id, {
      ...req.body,
      equipment_type: requestedTypes ? requestedTypes[0] : req.body.equipment_type,
      equipment_types: requestedTypes,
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
    const id = parsePositiveInt(req.params.id);
    if (!id) return sendError(res, 'Invalid booking ID.', 400);
    const existing = await bookings.getBookingById(id);
    if (!existing) return sendError(res, 'Booking not found.', 404);
    if (req.user?.role === 'farmer' && existing.farmer_user_id !== req.user.id) {
      return sendError(res, 'Access denied. You can only cancel your own bookings.', 403);
    }

    const booking = await bookings.cancelBooking(id);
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
    const id = parsePositiveInt(req.params.id);
    if (!id) return sendError(res, 'Invalid booking ID.', 400);
    const reason = req.body.priority_reason ? String(req.body.priority_reason).trim() : '';
    if (
      typeof req.body.priority_approved !== 'boolean' ||
      (req.body.priority_approved && !reason)
    )
      return sendError(res, 'priority_approved and a non-empty reason for approved priority are required.', 400);
    const booking = await bookings.setBookingPriority(id, {
      ...req.body,
      priority_reason: reason || null,
      approved_by: req.user.userId || req.user.id,
    });
    return booking
      ? sendSuccess(res, 'Booking priority record updated', booking)
      : sendError(res, 'Booking not found.', 404);
  } catch (e) {
    next(e);
  }
}
