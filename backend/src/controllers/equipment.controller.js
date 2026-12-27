import {
  createEquipment,
  getAllEquipment,
  getEquipmentById,
  updateEquipment,
  updateEquipmentStatus,
} from '../services/equipment.service.js';
import { sendSuccess, sendError } from '../utils/response.js';
import { parsePositiveInt } from '../utils/validate.js';

const ALLOWED_STATUSES = ['available', 'booked', 'in_use', 'maintenance', 'retired'];

export async function create(req, res, next) {
  try {
    const { name, equipment_type, rental_rate, rental_unit, meter_reading, status, code, model } = req.body;

    if (!name || !String(name).trim() || !equipment_type || !String(equipment_type).trim() || rental_rate === undefined || !rental_unit || !String(rental_unit).trim()) {
      return sendError(
        res,
        'name, equipment_type, rental_rate, and rental_unit are required.',
        400
      );
    }
    const rateNum = Number(rental_rate);
    if (!Number.isFinite(rateNum) || rateNum <= 0) {
      return sendError(res, 'rental_rate must be a positive number.', 400);
    }
    if (meter_reading !== undefined && meter_reading !== null && meter_reading !== '' && (!Number.isFinite(Number(meter_reading)) || Number(meter_reading) < 0)) {
      return sendError(res, 'meter_reading cannot be negative.', 400);
    }
    if (status && !ALLOWED_STATUSES.includes(status)) {
      return sendError(res, 'Invalid equipment status.', 400);
    }

    const item = await createEquipment({
      name: String(name).trim(),
      equipment_type: String(equipment_type).trim().toLowerCase(),
      rental_rate: rateNum,
      rental_unit: String(rental_unit).trim().toLowerCase(),
      meter_reading: meter_reading !== undefined && meter_reading !== '' ? Number(meter_reading) : 0,
      status,
      code: code ? String(code).trim() : null,
      model: model ? String(model).trim() : null,
    });
    return sendSuccess(res, 'Equipment added successfully', item, 201);
  } catch (err) {
    next(err);
  }
}

export async function list(req, res, next) {
  try {
    const { type, status } = req.query;
    const items = await getAllEquipment({ type, status });
    return sendSuccess(res, 'Equipment fetched successfully', items);
  } catch (err) {
    next(err);
  }
}

export async function getById(req, res, next) {
  try {
    const id = parsePositiveInt(req.params.id);
    if (!id) return sendError(res, 'Invalid equipment ID.', 400);
    const item = await getEquipmentById(id);
    if (!item) {
      return sendError(res, 'Equipment not found.', 404);
    }
    return sendSuccess(res, 'Equipment fetched successfully', item);
  } catch (err) {
    next(err);
  }
}

export async function update(req, res, next) {
  try {
    const id = parsePositiveInt(req.params.id);
    if (!id) return sendError(res, 'Invalid equipment ID.', 400);
    if (req.body.rental_rate !== undefined && req.body.rental_rate !== '' && (!Number.isFinite(Number(req.body.rental_rate)) || Number(req.body.rental_rate) <= 0)) {
      return sendError(res, 'rental_rate must be a positive number.', 400);
    }
    if (req.body.meter_reading !== undefined && req.body.meter_reading !== '' && (!Number.isFinite(Number(req.body.meter_reading)) || Number(req.body.meter_reading) < 0)) {
      return sendError(res, 'meter_reading cannot be negative.', 400);
    }
    const item = await updateEquipment(id, req.body);
    if (!item) {
      return sendError(res, 'Equipment not found.', 404);
    }
    return sendSuccess(res, 'Equipment updated successfully', item);
  } catch (err) {
    next(err);
  }
}

export async function changeStatus(req, res, next) {
  try {
    const id = parsePositiveInt(req.params.id);
    if (!id) return sendError(res, 'Invalid equipment ID.', 400);
    const { status } = req.body;
    if (!status || !ALLOWED_STATUSES.includes(status)) {
      return sendError(
        res,
        'Valid status is required (available, booked, in_use, maintenance, retired).',
        400
      );
    }
    const item = await updateEquipmentStatus(id, status);
    if (!item) {
      return sendError(res, 'Equipment not found.', 404);
    }
    return sendSuccess(res, 'Equipment status updated successfully', item);
  } catch (err) {
    next(err);
  }
}
