import {
  createOperator,
  getAllOperators,
  getOperatorById,
  updateOperator,
  updateOperatorStatus,
} from '../services/operator.service.js';
import { sendSuccess, sendError } from '../utils/response.js';

const ALLOWED_STATUSES = ['available', 'assigned', 'on_leave', 'inactive'];

export async function create(req, res, next) {
  try {
    const { user_id, phone, status, license_number, skills } = req.body;
    if (!user_id) {
      return sendError(res, 'user_id is required.', 400);
    }
    if (status && !ALLOWED_STATUSES.includes(status)) {
      return sendError(res, 'Invalid operator status.', 400);
    }
    const operator = await createOperator({ user_id, phone, status, license_number, skills });
    return sendSuccess(res, 'Operator created successfully', operator, 201);
  } catch (err) {
    next(err);
  }
}

export async function list(req, res, next) {
  try {
    const operators = await getAllOperators();
    return sendSuccess(res, 'Operators fetched successfully', operators);
  } catch (err) {
    next(err);
  }
}

export async function getById(req, res, next) {
  try {
    const operator = await getOperatorById(req.params.id);
    if (!operator) {
      return sendError(res, 'Operator not found.', 404);
    }
    return sendSuccess(res, 'Operator fetched successfully', operator);
  } catch (err) {
    next(err);
  }
}

export async function update(req, res, next) {
  try {
    const { phone, status, license_number, skills } = req.body;
    if (status && !ALLOWED_STATUSES.includes(status)) {
      return sendError(res, 'Invalid operator status.', 400);
    }
    const operator = await updateOperator(req.params.id, {
      phone,
      status,
      license_number,
      skills,
    });
    if (!operator) {
      return sendError(res, 'Operator not found.', 404);
    }
    return sendSuccess(res, 'Operator updated successfully', operator);
  } catch (err) {
    next(err);
  }
}

export async function changeStatus(req, res, next) {
  try {
    const { status } = req.body;
    if (!status || !ALLOWED_STATUSES.includes(status)) {
      return sendError(res, 'Valid status is required (available, assigned, on_leave, inactive).', 400);
    }
    const operator = await updateOperatorStatus(req.params.id, status);
    if (!operator) {
      return sendError(res, 'Operator not found.', 404);
    }
    return sendSuccess(res, 'Operator status updated successfully', operator);
  } catch (err) {
    next(err);
  }
}
