import pool from '../config/db.js';

export async function createFarmer({
  user_id,
  village_id,
  address,
  land_area,
  status,
  whatsapp_opt_in,
  preferred_language,
}) {
  const optIn = whatsapp_opt_in === true;
  const lang = preferred_language === 'en' ? 'en' : 'hi';
  const result = await pool.query(
    `INSERT INTO farmers (user_id, village_id, address, land_area, status, whatsapp_opt_in, whatsapp_opt_in_at, preferred_language)
     VALUES ($1, $2, $3, $4, $5, $6, CASE WHEN $6 THEN CURRENT_TIMESTAMP ELSE NULL END, $7)
     RETURNING *`,
    [
      user_id,
      village_id || null,
      address || null,
      land_area ?? null,
      status ? String(status).toLowerCase() : 'active',
      optIn,
      lang,
    ]
  );
  return result.rows[0];
}

export async function getAllFarmers(user) {
  const isFarmer = user?.role === 'farmer';
  const result = await pool.query(
    `SELECT f.id, f.user_id, u.name, u.email, u.phone,
            f.village_id, v.name AS village_name, v.district,
            f.address, f.land_area, f.status,
            f.whatsapp_opt_in, f.whatsapp_opt_in_at, f.preferred_language,
            f.created_at
     FROM farmers f
     JOIN users u ON u.id = f.user_id
     LEFT JOIN villages v ON v.id = f.village_id
     ${isFarmer ? 'WHERE f.user_id = $1' : ''}
     ORDER BY f.id ASC`,
    isFarmer ? [user.id] : []
  );
  return result.rows;
}

export async function getFarmerById(id) {
  const result = await pool.query(
    `SELECT f.id, f.user_id, u.name, u.email, u.phone,
            f.village_id, v.name AS village_name, v.district,
            f.address, f.land_area, f.status,
            f.whatsapp_opt_in, f.whatsapp_opt_in_at, f.preferred_language,
            f.created_at
     FROM farmers f
     JOIN users u ON u.id = f.user_id
     LEFT JOIN villages v ON v.id = f.village_id
     WHERE f.id = $1`,
    [id]
  );
  return result.rows[0] || null;
}

export async function updateFarmer(
  id,
  { village_id, address, land_area, status, whatsapp_opt_in, preferred_language }
) {
  const hasOptIn = typeof whatsapp_opt_in === 'boolean';
  const lang = preferred_language === 'en' ? 'en' : preferred_language === 'hi' ? 'hi' : null;
  const result = await pool.query(
    `UPDATE farmers
     SET village_id = COALESCE($1, village_id),
         address = COALESCE($2, address),
         land_area = COALESCE($3, land_area),
         status = COALESCE($4, status),
         whatsapp_opt_in = COALESCE($5::boolean, whatsapp_opt_in),
         whatsapp_opt_in_at = CASE
           WHEN $5::boolean IS TRUE AND whatsapp_opt_in = FALSE THEN CURRENT_TIMESTAMP
           WHEN $5::boolean IS FALSE THEN NULL
           ELSE whatsapp_opt_in_at
         END,
         preferred_language = COALESCE($6, preferred_language)
     WHERE id = $7
     RETURNING *`,
    [
      village_id || null,
      address ?? null,
      land_area ?? null,
      status ? String(status).toLowerCase() : null,
      hasOptIn ? whatsapp_opt_in : null,
      lang,
      id,
    ]
  );
  return result.rows[0] || null;
}

export async function updateFarmerWhatsappConsent(
  id,
  { whatsapp_opt_in, preferred_language }
) {
  const lang = preferred_language === 'en' ? 'en' : preferred_language === 'hi' ? 'hi' : null;
  const result = await pool.query(
    `UPDATE farmers
     SET whatsapp_opt_in = $1,
         whatsapp_opt_in_at = CASE WHEN $1 THEN COALESCE(whatsapp_opt_in_at, CURRENT_TIMESTAMP) ELSE NULL END,
         preferred_language = COALESCE($2, preferred_language)
     WHERE id = $3
     RETURNING id, user_id, whatsapp_opt_in, whatsapp_opt_in_at, preferred_language`,
    [Boolean(whatsapp_opt_in), lang, id]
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
