import pool from '../config/db.js';

export async function createFarmer({ user_id, village_id, address, land_area, status }) {
  try {
    const result = await pool.query(
      `INSERT INTO farmers (user_id, village_id, address, land_area, status)
       VALUES ($1, $2, $3, $4, $5)
       RETURNING *`,
      [
        user_id,
        village_id || null,
        address || null,
        land_area ?? null,
        status ? String(status).toLowerCase() : 'active',
      ]
    );
    return result.rows[0];
  } catch (err) {
    if (err.code === '23505') {
      const error = new Error('A farmer profile already exists for this user.');
      error.statusCode = 409;
      throw error;
    }
    throw err;
  }
}

export async function getAllFarmers() {
  const result = await pool.query(
    `SELECT f.id, f.user_id, u.name, u.email, u.phone,
            f.village_id, v.name AS village_name, v.district,
            f.address, f.land_area, f.status, f.created_at
     FROM farmers f
     JOIN users u ON u.id = f.user_id
     LEFT JOIN villages v ON v.id = f.village_id
     ORDER BY f.id ASC`
  );
  return result.rows;
}

export async function getFarmerById(id) {
  const result = await pool.query(
    `SELECT f.id, f.user_id, u.name, u.email, u.phone,
            f.village_id, v.name AS village_name, v.district,
            f.address, f.land_area, f.status, f.created_at
     FROM farmers f
     JOIN users u ON u.id = f.user_id
     LEFT JOIN villages v ON v.id = f.village_id
     WHERE f.id = $1`,
    [id]
  );
  return result.rows[0] || null;
}

export async function updateFarmer(id, { village_id, address, land_area, status }) {
  const result = await pool.query(
    `UPDATE farmers
     SET village_id = COALESCE($1, village_id),
         address = COALESCE($2, address),
         land_area = COALESCE($3, land_area),
         status = COALESCE($4, status)
     WHERE id = $5
     RETURNING *`,
    [
      village_id || null,
      address ?? null,
      land_area ?? null,
      status ? String(status).toLowerCase() : null,
      id,
    ]
  );
  return result.rows[0] || null;
}

export async function getFarmerBookings(id) {
  const farmer = await getFarmerById(id);
  if (!farmer) {
    return null;
  }

  const bookingsResult = await pool.query(
    `SELECT id, equipment_type, booking_date, requested_date,
            area_acres, crop, request_source, status, notes, created_at
     FROM bookings
     WHERE farmer_id = $1
     ORDER BY booking_date DESC, id DESC`,
    [id]
  );

  return {
    farmer,
    bookings: bookingsResult.rows,
  };
}
