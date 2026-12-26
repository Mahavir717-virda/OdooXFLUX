import pool from '../config/db.js';
import { sendError, sendSuccess } from '../utils/response.js';

const DEFAULT_BIGHA_FACTOR = 0.625;

export async function list(req, res, next) {
  try {
    const conditions = [];
    const values = [];
    if (req.user?.role === 'farmer') {
      values.push(req.user.id);
      conditions.push(`f.user_id = $${values.length}`);
    } else if (req.query.farmer_id) {
      values.push(Number(req.query.farmer_id));
      conditions.push(`ff.farmer_id = $${values.length}`);
    }
    const where = conditions.length ? `WHERE ${conditions.join(' AND ')}` : '';
    const r = await pool.query(
      `SELECT ff.*, v.name AS village_name, u.name AS farmer_name
       FROM farmer_fields ff
       JOIN farmers f ON f.id = ff.farmer_id
       JOIN users u ON u.id = f.user_id
       LEFT JOIN villages v ON v.id = ff.village_id
       ${where}
       ORDER BY ff.id DESC`,
      values
    );
    return sendSuccess(res, 'Saved fields fetched successfully', r.rows);
  } catch (e) {
    next(e);
  }
}

export async function create(req, res, next) {
  try {
    const {
      farmer_id,
      village_id,
      name,
      area_acres,
      area_bigha,
      bigha_to_acres_factor,
    } = req.body;

    if (!farmer_id || !name) {
      return sendError(res, 'farmer_id and field name are required.', 400);
    }

    if (req.user?.role === 'farmer') {
      const owns = await pool.query(
        'SELECT 1 FROM farmers WHERE id = $1 AND user_id = $2',
        [farmer_id, req.user.id]
      );
      if (!owns.rows[0]) {
        return sendError(res, 'Access denied. You can only add fields to your own profile.', 403);
      }
    }

    const factor = Number(bigha_to_acres_factor || DEFAULT_BIGHA_FACTOR);
    if (!Number.isFinite(factor) || factor <= 0) {
      return sendError(res, 'bigha_to_acres_factor must be a positive number.', 400);
    }

    let acres = area_acres !== undefined && area_acres !== '' ? Number(area_acres) : null;
    const bigha = area_bigha !== undefined && area_bigha !== '' ? Number(area_bigha) : null;

    if (acres === null && bigha !== null) {
      if (!Number.isFinite(bigha) || bigha <= 0) {
        return sendError(res, 'area_bigha must be a positive number.', 400);
      }
      acres = Number((bigha * factor).toFixed(2));
    }

    if (acres === null || !Number.isFinite(acres) || acres <= 0) {
      return sendError(res, 'Provide a positive area_acres or area_bigha.', 400);
    }

    const r = await pool.query(
      `INSERT INTO farmer_fields (farmer_id, village_id, name, area_acres, area_bigha, bigha_to_acres_factor)
       VALUES ($1, $2, $3, $4, $5, $6)
       RETURNING *`,
      [farmer_id, village_id || null, name.trim(), acres, bigha, factor]
    );
    return sendSuccess(res, 'Field saved successfully', r.rows[0], 201);
  } catch (e) {
    next(e);
  }
}

export async function remove(req, res, next) {
  try {
    const existing = (
      await pool.query(
        `SELECT ff.id, f.user_id
         FROM farmer_fields ff
         JOIN farmers f ON f.id = ff.farmer_id
         WHERE ff.id = $1`,
        [req.params.id]
      )
    ).rows[0];
    if (!existing) {
      return sendError(res, 'Field not found.', 404);
    }
    if (req.user?.role === 'farmer' && Number(existing.user_id) !== Number(req.user.id)) {
      return sendError(res, 'Access denied. You can only delete your own fields.', 403);
    }
    await pool.query('DELETE FROM farmer_fields WHERE id = $1', [req.params.id]);
    return sendSuccess(res, 'Field deleted successfully', { id: Number(req.params.id) });
  } catch (e) {
    next(e);
  }
}
