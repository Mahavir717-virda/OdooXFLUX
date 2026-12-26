import pool from '../config/db.js';

export async function createOperator({ user_id, phone, status, license_number, skills }) {
  const result = await pool.query(
    `INSERT INTO operators (user_id, phone, status, license_number, skills)
     VALUES ($1, $2, $3, $4, $5)
     RETURNING *`,
    [user_id, phone || null, status || 'available', license_number || null, skills || null]
  );
  return result.rows[0];
}

export async function getAllOperators() {
  const result = await pool.query(
    `SELECT o.id, o.user_id, u.name, u.email, o.phone, o.status, o.license_number, o.skills, o.created_at
     FROM operators o
     JOIN users u ON u.id = o.user_id
     ORDER BY o.id ASC`
  );
  return result.rows;
}

export async function getOperatorById(id) {
  const result = await pool.query(
    `SELECT o.id, o.user_id, u.name, u.email, o.phone, o.status, o.license_number, o.skills, o.created_at
     FROM operators o
     JOIN users u ON u.id = o.user_id
     WHERE o.id = $1`,
    [id]
  );
  return result.rows[0] || null;
}

export async function updateOperator(id, { phone, status, license_number, skills }) {
  const result = await pool.query(
    `UPDATE operators
     SET phone = COALESCE($1, phone),
         status = COALESCE($2, status),
         license_number = COALESCE($3, license_number),
         skills = COALESCE($4, skills)
     WHERE id = $5
     RETURNING *`,
    [phone ?? null, status ?? null, license_number ?? null, skills ?? null, id]
  );
  return result.rows[0] || null;
}

export async function updateOperatorStatus(id, status) {
  const result = await pool.query(
    `UPDATE operators
     SET status = $1
     WHERE id = $2
     RETURNING *`,
    [status, id]
  );
  return result.rows[0] || null;
}
