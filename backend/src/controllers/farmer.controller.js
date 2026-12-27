import {
  createFarmer,
  getAllFarmers,
  getFarmerById,
  updateFarmer,
  updateFarmerWhatsappConsent,
  getFarmerBookings,
  getFarmerAuditLogs,
} from '../services/farmer.service.js';
import { sendSuccess, sendError } from '../utils/response.js';
import { isValidEmail, normalizeIndianMobile, parsePositiveInt } from '../utils/validate.js';

export async function create(req, res, next) {
  try {
    const {
      user_id,
      village_id,
      village,
      village_name,
      address,
      land_area,
      status,
      whatsapp_opt_in,
      preferred_language,
    } = req.body;
    if (!user_id) {
      return sendError(res, 'user_id is required.', 400);
    }
    const farmer = await createFarmer({
      user_id,
      village_id,
      village_name: village || village_name || null,
      address,
      land_area,
      status,
      whatsapp_opt_in,
      preferred_language,
    });
    return sendSuccess(res, 'Farmer created successfully', farmer, 201);
  } catch (err) {
    next(err);
  }
}

export async function list(req, res, next) {
  try {
    const farmers = await getAllFarmers(req.user);
    if (req.user?.role === 'farmer') {
      return sendSuccess(
        res,
        'Farmers fetched successfully',
        farmers.filter((f) => Number(f.user_id) === Number(req.user.id))
      );
    }
    return sendSuccess(res, 'Farmers fetched successfully', farmers);
  } catch (err) {
    next(err);
  }
}

export async function getById(req, res, next) {
  try {
    const id = parsePositiveInt(req.params.id);
    if (!id) return sendError(res, 'Invalid farmer ID.', 400);
    const farmer = await getFarmerById(id);
    if (!farmer) {
      return sendError(res, 'Farmer not found.', 404);
    }
    if (req.user.role === 'farmer' && farmer.user_id !== req.user.id) {
      return sendError(res, 'Access denied. You can only view your own profile.', 403);
    }
    return sendSuccess(res, 'Farmer fetched successfully', farmer);
  } catch (err) {
    next(err);
  }
}

export async function update(req, res, next) {
  try {
    const id = parsePositiveInt(req.params.id);
    if (!id) return sendError(res, 'Invalid farmer ID.', 400);
    const existing = await getFarmerById(id);
    if (!existing) {
      return sendError(res, 'Farmer not found.', 404);
    }
    if (req.user.role === 'farmer' && existing.user_id !== req.user.id) {
      return sendError(res, 'Access denied. You can only edit your own profile.', 403);
    }

    const {
      name,
      phone,
      email,
      village_id,
      village,
      village_name,
      address,
      land_area,
      status,
      whatsapp_opt_in,
      preferred_language,
    } = req.body;

    if (name !== undefined && String(name).trim().length < 2) {
      return sendError(res, 'Farmer name must be at least 2 characters.', 400);
    }
    const cleanPhone = phone !== undefined && String(phone).trim() ? normalizeIndianMobile(phone) : undefined;
    if (phone !== undefined && String(phone).trim() && !cleanPhone) {
      return sendError(res, 'Enter a valid 10-digit Indian mobile number.', 400);
    }
    if (email !== undefined && String(email).trim() && !isValidEmail(String(email).trim())) {
      return sendError(res, 'Enter a valid email address.', 400);
    }
    if (
      land_area !== undefined &&
      land_area !== null &&
      land_area !== '' &&
      (!Number.isFinite(Number(land_area)) || Number(land_area) < 0 || Number(land_area) > 5000)
    ) {
      return sendError(res, 'Land area must be a number between 0 and 5000 acres.', 400);
    }

    const farmer = await updateFarmer(id, {
      name,
      phone: cleanPhone ?? phone,
      email: email !== undefined && String(email).trim() ? String(email).trim().toLowerCase() : email,
      village_id,
      village_name: village || village_name || null,
      address,
      land_area,
      status,
      whatsapp_opt_in,
      preferred_language,
      updated_by: req.user?.id || null,
    });
    return sendSuccess(res, 'Farmer updated successfully', farmer);
  } catch (err) {
    next(err);
  }
}

export async function auditLogs(req, res, next) {
  try {
    const id = parsePositiveInt(req.params.id);
    if (!id) return sendError(res, 'Invalid farmer ID.', 400);
    const existing = await getFarmerById(id);
    if (!existing) {
      return sendError(res, 'Farmer not found.', 404);
    }
    const logs = await getFarmerAuditLogs(id);
    return sendSuccess(res, 'Farmer audit logs fetched successfully', logs);
  } catch (err) {
    next(err);
  }
}

export async function updateConsent(req, res, next) {
  try {
    const id = parsePositiveInt(req.params.id);
    if (!id) return sendError(res, 'Invalid farmer ID.', 400);
    const existing = await getFarmerById(id);
    if (!existing) {
      return sendError(res, 'Farmer not found.', 404);
    }
    if (req.user.role === 'farmer' && existing.user_id !== req.user.id) {
      return sendError(
        res,
        'Access denied. You can only update your own WhatsApp preference.',
        403
      );
    }
    const { whatsapp_opt_in, preferred_language } = req.body;
    if (typeof whatsapp_opt_in !== 'boolean') {
      return sendError(res, 'whatsapp_opt_in boolean is required.', 400);
    }
    const lang = preferred_language === 'en' ? 'en' : preferred_language === 'hi' ? 'hi' : undefined;
    const updated = await updateFarmerWhatsappConsent(id, {
      whatsapp_opt_in,
      preferred_language: lang,
    });
    return sendSuccess(res, 'WhatsApp preference updated successfully', updated);
  } catch (err) {
    next(err);
  }
}

export async function bookings(req, res, next) {
  try {
    const id = parsePositiveInt(req.params.id);
    if (!id) return sendError(res, 'Invalid farmer ID.', 400);
    const data = await getFarmerBookings(id);
    if (!data) {
      return sendError(res, 'Farmer not found.', 404);
    }
    if (req.user.role === 'farmer' && data.farmer.user_id !== req.user.id) {
      return sendError(res, 'Access denied. You can only view your own bookings.', 403);
    }
    return sendSuccess(res, 'Farmer booking history fetched successfully', data);
  } catch (err) {
    next(err);
  }
}
