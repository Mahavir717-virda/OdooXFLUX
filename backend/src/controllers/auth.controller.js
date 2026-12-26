import { registerUser, loginUser, getUserById } from '../services/auth.service.js';
import { sendSuccess, sendError } from '../utils/response.js';

const ALLOWED_ROLES = ['admin', 'manager', 'operator', 'farmer'];

export async function register(req, res, next) {
  try {
    const { name, email, phone, password } = req.body;

    if (!name || !password) {
      return sendError(res, 'name and password are required.', 400);
    }

    if (!email && !phone) {
      return sendError(res, 'Either email or phone is required.', 400);
    }

    // Public registration always creates a farmer account
    const user = await registerUser({ name, email, phone, password, role: 'farmer' });
    return sendSuccess(res, 'User registered successfully', user, 201);
  } catch (err) {
    next(err);
  }
}

export async function createUserByAdmin(req, res, next) {
  try {
    const { name, email, phone, password, role } = req.body;

    if (!name || !password || !role) {
      return sendError(res, 'name, password, and role are required.', 400);
    }

    if (!email && !phone) {
      return sendError(res, 'Either email or phone is required.', 400);
    }

    if (!ALLOWED_ROLES.includes(role)) {
      return sendError(res, 'Invalid role. Must be admin, manager, operator, or farmer.', 400);
    }

    const user = await registerUser({ name, email, phone, password, role });
    return sendSuccess(res, 'User created successfully', user, 201);
  } catch (err) {
    next(err);
  }
}

export async function login(req, res, next) {
  try {
    const { email, phone, password } = req.body;

    if ((!email && !phone) || !password) {
      return sendError(res, 'Email or phone and password are required.', 400);
    }

    const result = await loginUser({ email, phone, password });
    return sendSuccess(res, 'Login successful', result);
  } catch (err) {
    next(err);
  }
}

export async function me(req, res, next) {
  try {
    const userId = req.user?.id || req.user?.userId;
    const user = await getUserById(userId);
    if (!user) {
      return sendError(res, 'User not found.', 404);
    }
    return sendSuccess(res, 'User profile fetched successfully', { user });
  } catch (err) {
    next(err);
  }
}

export async function logout(req, res) {
  return sendSuccess(res, 'Logged out successfully', {});
}
