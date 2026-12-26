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
  { name, phone, email, village_id, address, land_area, status, whatsapp_opt_in, preferred_language, updated_by = null }
) {
  const c = await pool.connect();
  try {
    await c.query('BEGIN');
    const existing = (
      await c.query(
        `SELECT f.id, f.user_id, f.village_id, f.address, f.land_area, f.status,
                f.whatsapp_opt_in, f.preferred_language,
                u.name, u.phone, u.email
         FROM farmers f
         JOIN users u ON u.id = f.user_id
         WHERE f.id = $1
         FOR UPDATE OF f, u`,
        [id]
      )
    ).rows[0];
    if (!existing) {
      await c.query('ROLLBACK');
      return null;
    }

    const cleanName = name !== undefined && String(name).trim() ? String(name).trim() : null;
    const cleanPhone = phone !== undefined && String(phone).trim() ? String(phone).trim() : null;
    const cleanEmail = email !== undefined && String(email).trim() ? String(email).trim() : null;
    const cleanVillage = village_id ? Number(village_id) : null;
    const cleanAddress = address !== undefined ? address : null;

    if (cleanName !== null || cleanPhone !== null || cleanEmail !== null) {
      await c.query(
        `UPDATE users
         SET name = COALESCE($1, name),
             phone = COALESCE($2, phone),
             email = COALESCE($3, email)
         WHERE id = $4`,
        [cleanName, cleanPhone, cleanEmail, existing.user_id]
      );
    }

    const hasOptIn = typeof whatsapp_opt_in === 'boolean';
    const lang = preferred_language === 'en' ? 'en' : preferred_language === 'hi' ? 'hi' : null;
    await c.query(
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
       WHERE id = $7`,
      [
        cleanVillage,
        cleanAddress,
        land_area ?? null,
        status ? String(status).toLowerCase() : null,
        hasOptIn ? whatsapp_opt_in : null,
        lang,
        id,
      ]
    );

    const updated = (
      await c.query(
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
      )
    ).rows[0];

    // Record exact field diff in farmer_audit_logs (non-blocking if migration pending)
    const trackedFields = ['name', 'phone', 'email', 'village_id', 'address', 'land_area', 'status'];
    const updatedFields = [];
    const prevVals = {};
    const newVals = {};
    for (const field of trackedFields) {
      const oldV = existing[field] ?? null;
      const newV = updated[field] ?? null;
      if (String(oldV) !== String(newV)) {
        updatedFields.push(field);
        prevVals[field] = oldV;
        newVals[field] = newV;
      }
    }
    if (updatedFields.length > 0) {
      try {
        await c.query(
          `INSERT INTO farmer_audit_logs (farmer_id, updated_fields, previous_values, new_values, updated_by)
           VALUES ($1, $2, $3::jsonb, $4::jsonb, $5)`,
          [
            id,
            updatedFields,
            JSON.stringify(prevVals),
            JSON.stringify(newVals),
            updated_by,
          ]
        );
      } catch {
        // Ignore if migration 010 hasn't been applied yet
      }
    }

    await c.query('COMMIT');
    return updated || null;
  } catch (err) {
    await c.query('ROLLBACK');
    throw err;
  } finally {
    c.release();
  }
}

export async function getFarmerAuditLogs(id) {
  try {
    const r = await pool.query(
      `SELECT al.*, u.name AS updated_by_name
       FROM farmer_audit_logs al
       LEFT JOIN users u ON u.id = al.updated_by
       WHERE al.farmer_id = $1
       ORDER BY al.created_at DESC, al.id DESC`,
      [id]
    );
    return r.rows;
  } catch {
    return [];
  }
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
