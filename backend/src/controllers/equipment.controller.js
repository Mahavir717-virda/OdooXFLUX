import {
  createEquipment,
  getAllEquipment,
  getEquipmentById,
  updateEquipment,
  updateEquipmentStatus,
} from '../services/equipment.service.js';
import { sendSuccess, sendError } from '../utils/response.js';

const ALLOWED_STATUSES = ['available', 'booked', 'in_use', 'maintenance', 'retired'];

export async function create(req, res, next) {
  try {
    const { name, equipment_type, rental_rate, rental_unit, meter_reading, status, code, model } = req.body;

    if (!name || !equipment_type || rental_rate === undefined || !rental_unit) {
      return sendError(
        res,
        'name, equipment_type, rental_rate, and rental_unit are required.',
        400
      );
    }

    const item = await createEquipment({
      name,
      equipment_type,
      rental_rate,
      rental_unit,
      meter_reading,
      status,
      code,
      model,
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
    const item = await getEquipmentById(req.params.id);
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
    const item = await updateEquipment(req.params.id, req.body);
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
    const { status } = req.body;
    if (!status || !ALLOWED_STATUSES.includes(status)) {
      return sendError(
        res,
        'Valid status is required (available, booked, in_use, maintenance, retired).',
        400
      );
    }
    const item = await updateEquipmentStatus(req.params.id, status);
    if (!item) {
      return sendError(res, 'Equipment not found.', 404);
    }
    return sendSuccess(res, 'Equipment status updated successfully', item);
  } catch (err) {
    next(err);
  }
}
