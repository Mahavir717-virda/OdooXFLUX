import * as fuel from '../services/fuel.service.js';
import { sendError, sendSuccess } from '../utils/response.js';

export async function create(req, res, next) {
  try {
    const b = req.body;
    if (
      !b.equipment_id ||
      !Number.isFinite(Number(b.fuel_litres)) ||
      Number(b.fuel_litres) <= 0 ||
      !Number.isFinite(Number(b.price_per_litre)) ||
      Number(b.price_per_litre) < 0
    )
      return sendError(
        res,
        'equipment_id, positive fuel_litres and non-negative price_per_litre are required.',
        400
      );
    return sendSuccess(
      res,
      'Fuel fill recorded successfully',
      await fuel.recordFuel(b),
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
