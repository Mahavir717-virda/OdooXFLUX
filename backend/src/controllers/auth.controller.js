import jwt from 'jsonwebtoken';
import {
  registerUser,
  loginUser,
  getUserById,
  requestPasswordResetCode,
  verifyPasswordResetCode,
  resetPasswordWithCode,
} from '../services/auth.service.js';
import { sendSuccess, sendError } from '../utils/response.js';
import { isValidEmail, normalizeIndianMobile } from '../utils/validate.js';

const ALLOWED_ROLES = ['admin', 'manager', 'operator', 'farmer'];

function resolveAuthenticatedCaller(req) {
  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    return null;
  }
  const token = authHeader.split(' ')[1];
  try {
    return jwt.verify(token, process.env.JWT_SECRET);
  } catch {
    return null;
  }
}

export async function register(req, res, next) {
  try {
    const { name, email, phone, password, village, village_name } = req.body;

    const cleanName = String(name || '').trim();
    const cleanEmail = email ? String(email).trim().toLowerCase() : null;
    const cleanPhone = phone ? normalizeIndianMobile(phone) : null;

    if (!cleanName || !password) {
      return sendError(res, 'name and password are required.', 400);
    }
    if (cleanName.length < 2) {
      return sendError(res, 'Name must be at least 2 characters.', 400);
    }
    if (String(password).length < 6) {
      return sendError(res, 'Password must be at least 6 characters.', 400);
    }

    if (!email && !phone) {
      return sendError(res, 'Either email or phone is required.', 400);
    }
    if (email && !isValidEmail(cleanEmail)) {
      return sendError(res, 'Enter a valid email address.', 400);
    }
    if (phone && !cleanPhone) {
      return sendError(res, 'Enter a valid 10-digit Indian mobile number.', 400);
    }

    // Public registration always creates a farmer account
    const user = await registerUser({
      name: cleanName,
      email: cleanEmail,
      phone: cleanPhone,
      password,
      role: 'farmer',
      villageName: village || village_name || null,
    });
    return sendSuccess(res, 'User registered successfully', user, 201);
  } catch (err) {
    next(err);
  }
}

export async function createUserByAdmin(req, res, next) {
  try {
    const { name, email, phone, password, role } = req.body;

    const cleanName = String(name || '').trim();
    const cleanEmail = email ? String(email).trim().toLowerCase() : null;
    const cleanPhone = phone ? normalizeIndianMobile(phone) : null;

    if (!cleanName || !password || !role) {
      return sendError(res, 'name, password, and role are required.', 400);
    }
    if (String(password).length < 6) {
      return sendError(res, 'Password must be at least 6 characters.', 400);
    }

    if (!email && !phone) {
      return sendError(res, 'Either email or phone is required.', 400);
    }
    if (email && !isValidEmail(cleanEmail)) {
      return sendError(res, 'Enter a valid email address.', 400);
    }
    if (phone && !cleanPhone) {
      return sendError(res, 'Enter a valid 10-digit Indian mobile number.', 400);
    }

    if (!ALLOWED_ROLES.includes(role)) {
      return sendError(res, 'Invalid role. Must be admin, manager, operator, or farmer.', 400);
    }

    // Public self-registration is strictly limited to farmer accounts.
    // Creating privileged roles requires an authenticated authorized caller.
    if (role !== 'farmer') {
      const caller = resolveAuthenticatedCaller(req);
      if (!caller) {
        return sendError(
          res,
          'Authentication required to register non-farmer accounts.',
          401
        );
      }
      const callerRecord = await getUserById(caller.id || caller.userId);
      const callerRole = callerRecord?.role;
      const canCreate =
        callerRole === 'admin' ||
        (callerRole === 'manager' && role === 'operator');
      if (!canCreate) {
        return sendError(
          res,
          'Access denied. Insufficient permissions to register this role.',
          403
        );
      }
    }

    const user = await registerUser({
      name: cleanName,
      email: cleanEmail,
      phone: cleanPhone,
      password,
      role,
    });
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

export async function forgotPassword(req, res, next) {
  try {
    const email = String(req.body?.email || '').trim().toLowerCase();
    if (!email || !isValidEmail(email)) {
      return sendError(res, 'Enter a valid registered email address.', 400);
    }
    const result = await requestPasswordResetCode(email);
    return sendSuccess(res, result.message, result);
  } catch (err) {
    next(err);
  }
}

export async function verifyResetCode(req, res, next) {
  try {
    const email = String(req.body?.email || '').trim().toLowerCase();
    const code = String(req.body?.code || '').trim();
    if (!email || !isValidEmail(email)) {
      return sendError(res, 'Enter a valid email address.', 400);
    }
    if (!/^\d{6}$/.test(code)) {
      return sendError(res, 'Enter the 6-digit verification code sent to your email.', 400);
    }
    const result = await verifyPasswordResetCode({ email, code });
    return sendSuccess(res, 'Verification code confirmed. You can now set a new password.', result);
  } catch (err) {
    next(err);
  }
}

export async function resetPassword(req, res, next) {
  try {
    const email = String(req.body?.email || '').trim().toLowerCase();
    const code = String(req.body?.code || '').trim();
    const newPassword = String(req.body?.new_password || req.body?.password || '');
    if (!email || !isValidEmail(email)) {
      return sendError(res, 'Enter a valid email address.', 400);
    }
    if (!/^\d{6}$/.test(code)) {
      return sendError(res, 'Enter the 6-digit verification code.', 400);
    }
    if (newPassword.length < 6) {
      return sendError(res, 'New password must be at least 6 characters.', 400);
    }
    const result = await resetPasswordWithCode({ email, code, newPassword });
    return sendSuccess(res, 'Password reset successfully. Please log in with your new password.', result);
  } catch (err) {
    next(err);
  }
}
