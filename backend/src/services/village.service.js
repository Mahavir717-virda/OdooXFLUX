import pool from '../config/db.js';

export async function createVillage({ name, district }) {
  const result = await pool.query(
    'INSERT INTO villages (name, district) VALUES ($1, $2) RETURNING *',
    [name, district || null]
  );
  return result.rows[0];
}

export async function getAllVillages() {
  const result = await pool.query('SELECT * FROM villages ORDER BY id ASC');
  return result.rows;
}

export async function updateVillage(id, { name, district }) {
  const result = await pool.query(
    `UPDATE villages
     SET name = COALESCE($1, name),
         district = COALESCE($2, district)
     WHERE id = $3
     RETURNING *`,
    [name || null, district || null, id]
  );
  return result.rows[0] || null;
}

export async function getFarmersByVillage(villageId) {
  const villageCheck = await pool.query('SELECT id, name, district FROM villages WHERE id = $1', [villageId]);
  if (villageCheck.rows.length === 0) {
    return null;
  }

  const farmersResult = await pool.query(
    `SELECT f.id, f.user_id, u.name, u.email, u.phone, f.village_id, f.address, f.created_at
     FROM farmers f
     JOIN users u ON u.id = f.user_id
     WHERE f.village_id = $1
     ORDER BY f.id ASC`,
    [villageId]
  );

  return {
    village: villageCheck.rows[0],
    farmers: farmersResult.rows,
  };
}
