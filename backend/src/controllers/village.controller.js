import {
  createVillage,
  getAllVillages,
  updateVillage,
  getFarmersByVillage,
} from '../services/village.service.js';
import { sendSuccess, sendError } from '../utils/response.js';
import { parsePositiveInt } from '../utils/validate.js';

export async function create(req, res, next) {
  try {
    const { name, district, taluka, pincode, distance_km } = req.body;
    if (!name || !String(name).trim()) {
      return sendError(res, 'Village name is required.', 400);
    }
    if (distance_km !== undefined && distance_km !== null && distance_km !== '' && (!Number.isFinite(Number(distance_km)) || Number(distance_km) < 0)) {
      return sendError(res, 'distance_km cannot be negative.', 400);
    }
    const village = await createVillage({ name: String(name).trim(), district, taluka, pincode, distance_km });
    return sendSuccess(res, 'Village created successfully', village, 201);
  } catch (err) {
    next(err);
  }
}

export async function list(req, res, next) {
  try {
    const villages = await getAllVillages();
    return sendSuccess(res, 'Villages fetched successfully', villages);
  } catch (err) {
    next(err);
  }
}

export async function update(req, res, next) {
  try {
    const id = parsePositiveInt(req.params.id);
    if (!id) return sendError(res, 'Invalid village ID.', 400);
    const { name, district, taluka, pincode, distance_km } = req.body;
    if (name !== undefined && !String(name).trim()) {
      return sendError(res, 'Village name cannot be empty.', 400);
    }
    if (distance_km !== undefined && distance_km !== null && distance_km !== '' && (!Number.isFinite(Number(distance_km)) || Number(distance_km) < 0)) {
      return sendError(res, 'distance_km cannot be negative.', 400);
    }
    const village = await updateVillage(id, { name: name !== undefined ? String(name).trim() : undefined, district, taluka, pincode, distance_km });

    if (!village) {
      return sendError(res, 'Village not found.', 404);
    }

    return sendSuccess(res, 'Village updated successfully', village);
  } catch (err) {
    next(err);
  }
}

export async function listFarmers(req, res, next) {
  try {
    const id = parsePositiveInt(req.params.id);
    if (!id) return sendError(res, 'Invalid village ID.', 400);
    const data = await getFarmersByVillage(id);

    if (!data) {
      return sendError(res, 'Village not found.', 404);
    }

    return sendSuccess(res, 'Village farmers fetched successfully', data);
  } catch (err) {
    next(err);
  }
}
