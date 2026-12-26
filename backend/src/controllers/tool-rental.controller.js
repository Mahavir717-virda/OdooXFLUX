import * as tools from '../services/tool-rental.service.js';
import { sendError, sendSuccess } from '../utils/response.js';

const valid = (v) => Number.isFinite(Number(v)) && Number(v) >= 0;

export async function checkout(req, res, next) {
  try {
    const b = req.body;
    if (
      !b.farmer_id ||
      !b.equipment_id ||
      !b.checkout_date ||
      !b.expected_return_date ||
      new Date(b.expected_return_date) < new Date(b.checkout_date)
    )
      return sendError(
        res,
        'farmer_id, equipment_id and valid checkout/expected-return dates are required.',
        400
      );
    if (
      (b.deposit_amount !== undefined && !valid(b.deposit_amount)) ||
      (b.daily_rate !== undefined && !valid(b.daily_rate)) ||
      (b.rental_amount !== undefined && !valid(b.rental_amount))
    )
      return sendError(res, 'Amounts cannot be negative.', 400);
    return sendSuccess(
      res,
      'Tool checked out successfully',
      await tools.checkout(b),
      201
    );
  } catch (e) {
    next(e);
  }
}

export async function returned(req, res, next) {
  try {
    const b = req.body;
    if (
      !b.actual_return_date ||
      (b.late_fee !== undefined && !valid(b.late_fee)) ||
      (b.damage_deduction !== undefined && !valid(b.damage_deduction))
    )
      return sendError(res, 'actual_return_date and non-negative deductions are required.', 400);
    return sendSuccess(
      res,
      'Tool returned and checked successfully',
      await tools.returnTool(req.params.id, b)
    );
  } catch (e) {
    next(e);
  }
}

export async function list(req, res, next) {
  try {
    const query = { ...req.query };
    if (req.user?.role === 'farmer') {
      query.farmer_user_id = req.user.id;
    }
    return sendSuccess(
      res,
      'Tool rentals fetched successfully',
      await tools.listRentals(query)
    );
  } catch (e) {
    next(e);
  }
}

export async function overdue(req, res, next) {
  try {
    return sendSuccess(
      res,
      'Overdue tool rentals fetched successfully',
      await tools.overdue()
    );
  } catch (e) {
    next(e);
  }
}
