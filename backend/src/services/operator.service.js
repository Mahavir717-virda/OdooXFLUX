import pool from '../config/db.js';

export async function createOperator({ user_id, phone, status }) {
  const result = await pool.query(
    `INSERT INTO operators (user_id, phone, status)
     VALUES ($1, $2, $3)
     RETURNING *`,
    [user_id, phone || null, status || 'available']
  );
  return result.rows[0];
}

export async function getAllOperators() {
  const result = await pool.query(
    `SELECT o.id, o.user_id, u.name, u.email, o.phone, o.status, o.created_at
     FROM operators o
     JOIN users u ON u.id = o.user_id
     ORDER BY o.id ASC`
  );
  return result.rows;
}

export async function getOperatorById(id) {
  const result = await pool.query(
    `SELECT o.id, o.user_id, u.name, u.email, o.phone, o.status, o.created_at
     FROM operators o
     JOIN users u ON u.id = o.user_id
     WHERE o.id = $1`,
    [id]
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
