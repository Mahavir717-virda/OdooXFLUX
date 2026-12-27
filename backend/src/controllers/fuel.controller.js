import * as fuel from '../services/fuel.service.js';
import { sendError, sendSuccess } from '../utils/response.js';
import { isValidDateStr, parsePositiveInt } from '../utils/validate.js';

export async function create(req, res, next) {
  try {
    const b = req.body;
    const equipmentId = parsePositiveInt(b.equipment_id);
    if (
      !equipmentId ||
      !Number.isFinite(Number(b.fuel_litres)) ||
      Number(b.fuel_litres) <= 0 ||
      !Number.isFinite(Number(b.price_per_litre)) ||
      Number(b.price_per_litre) < 0
    )
      return sendError(
        res,
        'Valid equipment_id, positive fuel_litres and non-negative price_per_litre are required.',
        400
      );
    if (b.booking_id !== undefined && b.booking_id !== null && b.booking_id !== '' && !parsePositiveInt(b.booking_id)) {
      return sendError(res, 'Invalid booking_id.', 400);
    }
    if (b.date && !isValidDateStr(String(b.date))) {
      return sendError(res, 'date must be a valid date in YYYY-MM-DD format.', 400);
    }
    return sendSuccess(
      res,
      'Fuel fill recorded successfully',
      await fuel.recordFuel({ ...b, equipment_id: equipmentId, booking_id: parsePositiveInt(b.booking_id) || null }),
      201
    );
  } catch (e) {
    next(e);
  }
}

export async function list(req, res, next) {
  try {
    return sendSuccess(
      res,
      'Fuel expenses fetched successfully',
      await fuel.listFuel(req.query)
    );
  } catch (e) {
    next(e);
  }
}
