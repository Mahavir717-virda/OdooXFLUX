import * as scheduling from '../services/scheduling.service.js';
import { sendSMS, getFarmerPhoneByBookingId } from '../services/sms.service.js';
import { sendError, sendSuccess } from '../utils/response.js';
import { isValidDateStr, parsePositiveInt } from '../utils/validate.js';

function window(body, { rejectPast = false } = {}) {
  if (
    !body.start_time ||
    !body.end_time ||
    Number.isNaN(Date.parse(body.start_time)) ||
    Number.isNaN(Date.parse(body.end_time))
  ) {
    return 'Valid start_time and end_time are required.';
  }
  const start = new Date(body.start_time);
  const end = new Date(body.end_time);
  if (rejectPast && start.getTime() < Date.now() - 60_000) {
    return 'Start time cannot be in the past.';
  }
  if (end <= start) {
    return 'End time must be after start time.';
  }
  return null;
}

export async function assign(req, res, next) {
  try {
    const e = window(req.body, { rejectPast: true });
    if (e) return sendError(res, e, 400);
    const booking_id = parsePositiveInt(req.body.booking_id);
    const equipment_id = parsePositiveInt(req.body.equipment_id);
    if (!booking_id || !equipment_id)
      return sendError(res, 'Valid booking_id and equipment_id are required.', 400);
    if (req.body.operator_id && !parsePositiveInt(req.body.operator_id))
      return sendError(res, 'Invalid operator_id.', 400);
    if (req.body.travel_from_village_id && !parsePositiveInt(req.body.travel_from_village_id))
      return sendError(res, 'Invalid travel_from_village_id.', 400);
    const assignment = await scheduling.createAssignment({
      ...req.body,
      booking_id,
      equipment_id,
      operator_id: parsePositiveInt(req.body.operator_id) || undefined,
      travel_from_village_id: parsePositiveInt(req.body.travel_from_village_id) || undefined,
    });
    getFarmerPhoneByBookingId(assignment.booking_id)
      .then((phone) =>
        sendSMS(
          phone,
          `Dharti Agri Rentals: An operator has been assigned to your booking ${assignment.booking_id}. Contact our team for details.`
        )
      )
      .catch((err) => console.error('[SMS] Assignment error:', err.message));
    return sendSuccess(res, 'Booking assigned successfully', assignment, 201);
  } catch (e) {
    next(e);
  }
}

export async function assignments(req, res, next) {
  try {
    return sendSuccess(
      res,
      'Assignments fetched successfully',
      await scheduling.getAssignments(req.query)
    );
  } catch (e) {
    next(e);
  }
}

export async function equipment(req, res, next) {
  try {
    const e = window(req.query);
    if (e) return sendError(res, e, 400);
    return sendSuccess(
      res,
      'Available equipment fetched successfully',
      await scheduling.availableEquipment(req.query)
    );
  } catch (e) {
    next(e);
  }
}

export async function operators(req, res, next) {
  try {
    const e = window(req.query);
    if (e) return sendError(res, e, 400);
    return sendSuccess(
      res,
      'Available operators fetched successfully',
      await scheduling.availableOperators(req.query)
    );
  } catch (e) {
    next(e);
  }
}

function validateDateQuery(date) {
  if (!date) return null;
  if (!isValidDateStr(String(date))) {
    return 'date must be a valid calendar date in YYYY-MM-DD format.';
  }
  return null;
}

export async function summary(req, res, next) {
  try {
    const err = validateDateQuery(req.query.date);
    if (err) return sendError(res, err, 400);
    return sendSuccess(
      res,
      'Scheduling availability summary fetched successfully',
      await scheduling.getSchedulingSummary({ date: req.query.date || null })
    );
  } catch (e) {
    next(e);
  }
}

export async function operatorsSummary(req, res, next) {
  try {
    const err = validateDateQuery(req.query.date);
    if (err) return sendError(res, err, 400);
    return sendSuccess(
      res,
      'Operator pool summary fetched successfully',
      await scheduling.getOperatorPoolSummary({ date: req.query.date || null })
    );
  } catch (e) {
    next(e);
  }
}

export async function fleetSummary(req, res, next) {
  try {
    const err = validateDateQuery(req.query.date);
    if (err) return sendError(res, err, 400);
    return sendSuccess(
      res,
      'Fleet availability summary fetched successfully',
      await scheduling.getFleetSummary({
        date: req.query.date || null,
        include_tools: req.query.include_tools,
      })
    );
  } catch (e) {
    next(e);
  }
}

export async function travelTimes(req, res, next) {
  try {
    return sendSuccess(
      res,
      'Travel-time information fetched successfully',
      await scheduling.listTravelTimes(req.query)
    );
  } catch (e) {
    next(e);
  }
}

export async function saveTravelTime(req, res, next) {
  try {
    const b = req.body;
    const fromId = parsePositiveInt(b.from_village_id);
    const toId = parsePositiveInt(b.to_village_id);
    if (
      !fromId ||
      !toId ||
      fromId === toId ||
      !Number.isFinite(Number(b.travel_minutes)) ||
      Number(b.travel_minutes) < 0
    )
      return sendError(
        res,
        'Different valid from_village_id and to_village_id plus a non-negative travel_minutes are required.',
        400
      );
    return sendSuccess(
      res,
      'Travel time saved successfully',
      await scheduling.upsertTravelTime({ ...b, from_village_id: fromId, to_village_id: toId }),
      201
    );
  } catch (e) {
    next(e);
  }
}

export async function listRainfall(req, res, next) {
  try {
    return sendSuccess(
      res,
      'Rainfall records fetched successfully',
      await scheduling.listRainfall(req.query)
    );
  } catch (e) {
    next(e);
  }
}

export async function recordRainfall(req, res, next) {
  try {
    const b = req.body;
    const villageId = parsePositiveInt(b.village_id);
    if (
      !villageId ||
      !isValidDateStr(String(b.recorded_date || '')) ||
      !Number.isFinite(Number(b.rainfall_mm)) ||
      Number(b.rainfall_mm) < 0
    )
      return sendError(
        res,
        'Valid village_id, recorded_date (YYYY-MM-DD) and non-negative rainfall_mm are required.',
        400
      );
    return sendSuccess(
      res,
      'Rainfall recorded successfully',
      await scheduling.rainfall({ ...b, village_id: villageId }),
      201
    );
  } catch (e) {
    next(e);
  }
}

export async function rainfallSummary(req, res, next) {
  try {
    const q = req.query;
    const villageId = parsePositiveInt(q.village_id);
    if (!villageId || !isValidDateStr(String(q.from_date || '')) || !isValidDateStr(String(q.to_date || '')))
      return sendError(
        res,
        'Valid village_id, from_date and to_date (YYYY-MM-DD) are required.',
        400
      );
    if (String(q.to_date) < String(q.from_date))
      return sendError(res, 'to_date cannot be earlier than from_date.', 400);
    const d = await scheduling.rainfallSummary({ ...q, village_id: villageId });
    return d
      ? sendSuccess(res, 'Rainfall accumulation fetched successfully', d)
      : sendError(res, 'Village not found.', 404);
  } catch (e) {
    next(e);
  }
}
