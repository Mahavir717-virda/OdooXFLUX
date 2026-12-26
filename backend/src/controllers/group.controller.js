import pool from '../config/db.js';
import { sendError, sendSuccess } from '../utils/response.js';

export async function list(req, res, next) {
  try {
    const groups = (
      await pool.query(
        `SELECT fg.*,
                v.name AS village_name,
                (SELECT COUNT(*)::int FROM farmer_group_members fgm WHERE fgm.group_id = fg.id) AS member_count
         FROM farmer_groups fg
         LEFT JOIN villages v ON v.id = fg.village_id
         ORDER BY fg.id ASC`
      )
    ).rows;
    const members = (
      await pool.query(
        `SELECT fgm.group_id, fgm.farmer_id, u.name, u.phone
         FROM farmer_group_members fgm
         JOIN farmers f ON f.id = fgm.farmer_id
         JOIN users u ON u.id = f.user_id
         ORDER BY u.name ASC`
      )
    ).rows;
    const overrides = (
      await pool.query(
        `SELECT id, group_id, equipment_type, special_rate
         FROM rate_overrides
         ORDER BY equipment_type ASC`
      )
    ).rows;

    const data = groups.map((g) => ({
      ...g,
      members: members.filter((m) => m.group_id === g.id),
      rate_overrides: overrides.filter((o) => o.group_id === g.id),
    }));
    return sendSuccess(res, 'Farmer groups fetched successfully', data);
  } catch (e) {
    next(e);
  }
}

export async function create(req, res, next) {
  try {
    const { name, village_id } = req.body;
    if (!name || !String(name).trim()) {
      return sendError(res, 'Group name is required.', 400);
    }
    const r = await pool.query(
      'INSERT INTO farmer_groups (name, village_id) VALUES ($1, $2) RETURNING *',
      [String(name).trim(), village_id || null]
    );
    return sendSuccess(res, 'Farmer group created successfully', r.rows[0], 201);
  } catch (e) {
    next(e);
  }
}

export async function update(req, res, next) {
  try {
    const { name, village_id } = req.body;
    const r = await pool.query(
      `UPDATE farmer_groups
       SET name = COALESCE($1, name),
           village_id = COALESCE($2, village_id)
       WHERE id = $3
       RETURNING *`,
      [name ? String(name).trim() : null, village_id || null, req.params.id]
    );
    return r.rows[0]
      ? sendSuccess(res, 'Farmer group updated successfully', r.rows[0])
      : sendError(res, 'Farmer group not found.', 404);
  } catch (e) {
    next(e);
  }
}

export async function remove(req, res, next) {
  try {
    const r = await pool.query(
      'DELETE FROM farmer_groups WHERE id = $1 RETURNING id',
      [req.params.id]
    );
    return r.rows[0]
      ? sendSuccess(res, 'Farmer group deleted successfully', r.rows[0])
      : sendError(res, 'Farmer group not found.', 404);
  } catch (e) {
    next(e);
  }
}

export async function addMember(req, res, next) {
  try {
    const { farmer_id } = req.body;
    if (!farmer_id) {
      return sendError(res, 'farmer_id is required.', 400);
    }
    const r = await pool.query(
      `INSERT INTO farmer_group_members (group_id, farmer_id)
       VALUES ($1, $2)
       ON CONFLICT (group_id, farmer_id) DO NOTHING
       RETURNING *`,
      [req.params.id, farmer_id]
    );
    return sendSuccess(res, 'Member added to group', r.rows[0] || { group_id: Number(req.params.id), farmer_id: Number(farmer_id) }, 201);
  } catch (e) {
    next(e);
  }
}

export async function removeMember(req, res, next) {
  try {
    await pool.query(
      'DELETE FROM farmer_group_members WHERE group_id = $1 AND farmer_id = $2',
      [req.params.id, req.params.farmerId]
    );
    return sendSuccess(res, 'Member removed from group', {
      group_id: Number(req.params.id),
      farmer_id: Number(req.params.farmerId),
    });
  } catch (e) {
    next(e);
  }
}

export async function upsertRate(req, res, next) {
  try {
    const { equipment_type, special_rate } = req.body;
    if (!equipment_type || !Number.isFinite(Number(special_rate)) || Number(special_rate) < 0) {
      return sendError(res, 'equipment_type and non-negative special_rate are required.', 400);
    }
    const r = await pool.query(
      `INSERT INTO rate_overrides (group_id, equipment_type, special_rate)
       VALUES ($1, $2, $3)
       ON CONFLICT (group_id, equipment_type)
       DO UPDATE SET special_rate = EXCLUDED.special_rate
       RETURNING *`,
      [req.params.id, String(equipment_type).toLowerCase(), Number(special_rate)]
    );
    return sendSuccess(res, 'Group rate saved successfully', r.rows[0], 201);
  } catch (e) {
    next(e);
  }
}

export async function removeRate(req, res, next) {
  try {
    await pool.query(
      'DELETE FROM rate_overrides WHERE id = $1 AND group_id = $2',
      [req.params.overrideId, req.params.id]
    );
    return sendSuccess(res, 'Group rate removed successfully', {
      id: Number(req.params.overrideId),
    });
  } catch (e) {
    next(e);
  }
}
