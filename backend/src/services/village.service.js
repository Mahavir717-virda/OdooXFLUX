import pool from '../config/db.js';

export async function createVillage({ name, district, taluka, pincode, distance_km }) {
  const result = await pool.query(
    `INSERT INTO villages (name, district, taluka, pincode, distance_km)
     VALUES ($1, $2, $3, $4, $5)
     RETURNING *`,
    [name, district || null, taluka || null, pincode || null, distance_km ?? null]
  );
  return result.rows[0];
}

export async function getAllVillages() {
  const result = await pool.query(
    `SELECT v.*,
            (SELECT COUNT(*)::int FROM farmers f WHERE f.village_id = v.id) AS farmer_count
     FROM villages v
     ORDER BY v.id ASC`
  );
  return result.rows;
}

export async function updateVillage(id, { name, district, taluka, pincode, distance_km }) {
  const result = await pool.query(
    `UPDATE villages
     SET name = COALESCE($1, name),
         district = COALESCE($2, district),
         taluka = COALESCE($3, taluka),
         pincode = COALESCE($4, pincode),
         distance_km = COALESCE($5, distance_km)
     WHERE id = $6
     RETURNING *`,
    [name || null, district || null, taluka ?? null, pincode ?? null, distance_km ?? null, id]
  );
  return result.rows[0] || null;
}

export async function getFarmersByVillage(villageId) {
  const villageCheck = await pool.query(
    'SELECT id, name, district, taluka, pincode, distance_km FROM villages WHERE id = $1',
    [villageId]
  );
  if (villageCheck.rows.length === 0) {
    return null;
  }

  const farmersResult = await pool.query(
    `SELECT f.id, f.user_id, u.name, u.email, u.phone, f.village_id, f.address, f.land_area, f.status, f.created_at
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
