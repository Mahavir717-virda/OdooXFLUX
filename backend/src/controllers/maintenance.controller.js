import * as m from '../services/maintenance.service.js';
import { sendError, sendSuccess } from '../utils/response.js';
import { isValidDateStr, parsePositiveInt } from '../utils/validate.js';

const TYPES = new Set(['regular_service', 'repair', 'inspection', 'breakdown']);
const STATUSES = new Set(['pending', 'in_progress', 'completed']);
const nonneg = v =>
  v === undefined || v === null || (Number.isFinite(Number(v)) && Number(v) >= 0);

const isBlank = (v) => v === undefined || v === null || String(v).trim() === '';

function validate(b, newRecord = false) {
  if (newRecord) {
    if (
      isBlank(b.equipment_id) ||
      isBlank(b.maintenance_type) ||
      isBlank(b.maintenance_date) ||
      isBlank(b.meter_reading) ||
      isBlank(b.next_service_hours) ||
      isBlank(b.cost) ||
      isBlank(b.status) ||
      isBlank(b.description)
    ) {
      return 'All fields are required: equipment_id, maintenance_type, maintenance_date, meter_reading, next_service_hours, cost, status and description.';
    }
  }
  if (b.maintenance_type && !TYPES.has(b.maintenance_type))
    return 'maintenance_type must be regular_service, repair, inspection or breakdown.';
  if (b.status && !STATUSES.has(b.status))
    return 'Invalid maintenance status.';
  if (b.maintenance_date && !isValidDateStr(String(b.maintenance_date)))
    return 'maintenance_date must be a valid date in YYYY-MM-DD format.';
  if (b.scheduled_end_date && !isValidDateStr(String(b.scheduled_end_date)))
    return 'scheduled_end_date must be a valid date in YYYY-MM-DD format.';
  if (
    b.maintenance_date &&
    b.scheduled_end_date &&
    String(b.scheduled_end_date) < String(b.maintenance_date)
  )
    return 'scheduled_end_date cannot be earlier than maintenance_date.';
  if (b.equipment_id !== undefined && !isBlank(b.equipment_id) && !parsePositiveInt(b.equipment_id))
    return 'equipment_id must be a valid positive integer.';
  if (!nonneg(b.meter_reading) || !nonneg(b.next_service_hours) || !nonneg(b.cost))
    return 'Meter readings, next service hours and cost cannot be negative.';
  return null;
}

export async function create(req, res, next) {
  try {
    const e = validate(req.body, true);
    if (e) return sendError(res, e, 400);
    return sendSuccess(
      res,
      'Maintenance record created successfully',
      await m.createMaintenance(req.body),
      201
    );
  } catch (e) {
    next(e);
  }
}

export async function update(req, res, next) {
  try {
    const id = parsePositiveInt(req.params.id);
    if (!id) return sendError(res, 'Invalid maintenance ID.', 400);
    const e = validate(req.body);
    if (e) return sendError(res, e, 400);
    return sendSuccess(
      res,
      'Maintenance record updated successfully',
      await m.updateMaintenance(id, req.body)
    );
  } catch (e) {
    next(e);
  }
}

export async function list(req, res, next) {
  try {
    return sendSuccess(
      res,
      'Maintenance records fetched successfully',
      await m.listMaintenance(req.query)
    );
  } catch (e) {
    next(e);
  }
}

export async function upcoming(req, res, next) {
  try {
    return sendSuccess(
      res,
      'Upcoming services fetched successfully',
      await m.upcomingServices()
    );
  } catch (e) {
    next(e);
  }
}

export async function breakdowns(req, res, next) {
  try {
    return sendSuccess(
      res,
      'Breakdown records fetched successfully',
      await m.breakdowns()
    );
  } catch (e) {
    next(e);
  }
}

export async function affected(req, res, next) {
  try {
    const id = parsePositiveInt(req.params.id);
    if (!id) return sendError(res, 'Invalid maintenance ID.', 400);
    return sendSuccess(
      res,
      'Bookings affected by maintenance fetched successfully',
      await m.affectedBookings(id)
    );
  } catch (e) {
    next(e);
  }
}

export async function addPart(req, res, next) {
  try {
    const b = req.body;
    if (
      isBlank(b.name) ||
      isBlank(b.part_code) ||
      isBlank(b.category) ||
      isBlank(b.unit) ||
      isBlank(b.quantity) ||
      isBlank(b.min_stock) ||
      isBlank(b.price)
    ) {
      return sendError(
        res,
        'All fields are required: name, part_code, category, unit, quantity, min_stock and price.',
        400
      );
    }
    if (!nonneg(b.quantity) || !nonneg(b.min_stock) || !nonneg(b.price))
      return sendError(res, 'quantity, min_stock and price cannot be negative.', 400);
    return sendSuccess(
      res,
      'Spare part created successfully',
      await m.createPart(b),
      201
    );
  } catch (e) {
    next(e);
  }
}

export async function parts(req, res, next) {
  try {
    return sendSuccess(
      res,
      'Spare parts fetched successfully',
      await m.listParts()
    );
  } catch (e) {
    next(e);
  }
}

export async function updatePart(req, res, next) {
  try {
    const partId = parsePositiveInt(req.params.partId);
    if (!partId) return sendError(res, 'Invalid spare part ID.', 400);
    if (!nonneg(req.body.quantity) || !nonneg(req.body.price) || !nonneg(req.body.min_stock))
      return sendError(res, 'quantity, min_stock and price cannot be negative.', 400);
    return sendSuccess(
      res,
      'Spare part updated successfully',
      await m.updatePart(partId, req.body)
    );
  } catch (e) {
    next(e);
  }
}

export async function usePart(req, res, next) {
  try {
    const id = parsePositiveInt(req.params.id);
    if (!id) return sendError(res, 'Invalid maintenance ID.', 400);
    const b = req.body;
    const partId = parsePositiveInt(b.spare_part_id);
    if (
      !partId ||
      !Number.isFinite(Number(b.quantity_used)) ||
      Number(b.quantity_used) <= 0
    )
      return sendError(res, 'Valid spare_part_id and positive quantity_used are required.', 400);
    return sendSuccess(
      res,
      'Part usage recorded successfully',
      await m.usePart(id, { ...b, spare_part_id: partId }),
      201
    );
  } catch (e) {
    next(e);
  }
}

export async function usedParts(req, res, next) {
  try {
    const id = parsePositiveInt(req.params.id);
    if (!id) return sendError(res, 'Invalid maintenance ID.', 400);
    return sendSuccess(
      res,
      'Parts used fetched successfully',
      await m.partsUsed(id)
    );
  } catch (e) {
    next(e);
  }
}
