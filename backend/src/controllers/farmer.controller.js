import {
  createFarmer,
  getAllFarmers,
  getFarmerById,
  updateFarmer,
  getFarmerBookings,
} from '../services/farmer.service.js';
import { sendSuccess, sendError } from '../utils/response.js';

export async function create(req, res, next) {
  try {
    const { user_id, village_id, address, land_area, status } = req.body;
    if (!user_id) {
      return sendError(res, 'user_id is required.', 400);
    }
    const farmer = await createFarmer({ user_id, village_id, address, land_area, status });
    return sendSuccess(res, 'Farmer created successfully', farmer, 201);
  } catch (err) {
    next(err);
  }
}

export async function list(req, res, next) {
  try {
    const farmers = await getAllFarmers();
    return sendSuccess(res, 'Farmers fetched successfully', farmers);
  } catch (err) {
    next(err);
  }
}

export async function getById(req, res, next) {
  try {
    const farmer = await getFarmerById(req.params.id);
    if (!farmer) {
      return sendError(res, 'Farmer not found.', 404);
    }
    if (
      req.user?.role === 'farmer' &&
      Number(farmer.user_id) !== Number(req.user.id)
    ) {
      return sendError(res, 'Access denied. You can only view your own farmer profile.', 403);
    }
    return sendSuccess(res, 'Farmer fetched successfully', farmer);
  } catch (err) {
    next(err);
  }
}

export async function update(req, res, next) {
  try {
    const { village_id, address, land_area, status } = req.body;
    const farmer = await updateFarmer(req.params.id, {
      village_id,
      address,
      land_area,
      status,
    });

    if (!farmer) {
      return sendError(res, 'Farmer not found.', 404);
    }

    return sendSuccess(res, 'Farmer updated successfully', farmer);
  } catch (err) {
    next(err);
  }
}

export async function bookings(req, res, next) {
  try {
    const data = await getFarmerBookings(req.params.id);
    if (!data) {
      return sendError(res, 'Farmer not found.', 404);
    }
    if (
      req.user?.role === 'farmer' &&
      Number(data.farmer.user_id) !== Number(req.user.id)
    ) {
      return sendError(res, 'Access denied. You can only view your own booking history.', 403);
    }
    return sendSuccess(res, 'Farmer booking history fetched successfully', data);
  } catch (err) {
    next(err);
  }
}
