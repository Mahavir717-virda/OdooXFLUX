import jwt from 'jsonwebtoken';
import pool from '../config/db.js';
import { sendError } from '../utils/response.js';

export async function authMiddleware(req, res, next) {
  const authHeader = req.headers.authorization;

  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    return sendError(res, 'Access denied. No token provided.', 401);
  }

  const token = authHeader.split(' ')[1];

  try {
    if (!process.env.JWT_SECRET) {
      return sendError(res, 'Server authentication is not configured.', 500);
    }
    const decoded = jwt.verify(token, process.env.JWT_SECRET);
    const { rows } = await pool.query(
      'SELECT id, name, role, COALESCE(is_active, TRUE) AS is_active FROM users WHERE id = $1',
      [decoded.id]
    );
    if (!rows[0] || !rows[0].is_active) {
      return sendError(res, 'Account is inactive or no longer exists.', 401);
    }
    req.user = {
      id: rows[0].id,
      name: rows[0].name,
      role: rows[0].role,
    };
    next();
  } catch {
    return sendError(res, 'Invalid or expired token.', 401);
  }
}
