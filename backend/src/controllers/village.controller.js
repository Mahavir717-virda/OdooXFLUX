import {
  createVillage,
  getAllVillages,
  updateVillage,
  getFarmersByVillage,
} from '../services/village.service.js';
import { sendSuccess, sendError } from '../utils/response.js';

export async function create(req, res, next) {
  try {
    const { name, district, taluka, pincode, distance_km } = req.body;
    if (!name) {
      return sendError(res, 'Village name is required.', 400);
    }
    const village = await createVillage({ name, district, taluka, pincode, distance_km });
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
    const { id } = req.params;
    const { name, district, taluka, pincode, distance_km } = req.body;
    const village = await updateVillage(id, { name, district, taluka, pincode, distance_km });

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
    const { id } = req.params;
    const data = await getFarmersByVillage(id);

    if (!data) {
      return sendError(res, 'Village not found.', 404);
    }

    return sendSuccess(res, 'Village farmers fetched successfully', data);
  } catch (err) {
    next(err);
  }
}
