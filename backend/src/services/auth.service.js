import bcrypt from 'bcrypt';
import jwt from 'jsonwebtoken';
import pool from '../config/db.js';
import { normalizeIndianMobile } from '../utils/validate.js';

const SALT_ROUNDS = 10;

async function resolveVillageId(client, villageName) {
  const clean = String(villageName || '').trim();
  if (!clean) return null;
  const existing = await client.query(
    'SELECT id FROM villages WHERE LOWER(name) = LOWER($1) LIMIT 1',
    [clean]
  );
  if (existing.rows[0]) return existing.rows[0].id;
  const inserted = await client.query(
    `INSERT INTO villages (name) VALUES ($1)
     ON CONFLICT (name) DO UPDATE SET name = EXCLUDED.name
     RETURNING id`,
    [clean]
  );
  return inserted.rows[0]?.id || null;
}

export async function registerUser({ name, email, phone, password, role, villageName }) {
  const cleanEmail = email ? String(email).trim().toLowerCase() : null;
  const cleanPhone = phone ? String(phone).trim() : null;
  const hashedPassword = await bcrypt.hash(password, SALT_ROUNDS);
  const client = await pool.connect();

  const query = `
    INSERT INTO users (name, email, phone, password, role)
    VALUES ($1, $2, $3, $4, $5)
    RETURNING id, name, email, phone, role, created_at
  `;

  try {
    await client.query('BEGIN');
    if (cleanEmail) {
      const dupEmail = await client.query(
        'SELECT 1 FROM users WHERE LOWER(email) = LOWER($1) LIMIT 1',
        [cleanEmail]
      );
      if (dupEmail.rows[0]) {
        const error = new Error('Email or phone number already exists.');
        error.statusCode = 409;
        throw error;
      }
    }
    const result = await client.query(query, [
      String(name).trim(),
      cleanEmail,
      cleanPhone,
      hashedPassword,
      role,
    ]);
    const user = result.rows[0];
    if (role === 'farmer') {
      const villageId = await resolveVillageId(client, villageName);
      await client.query(
        `INSERT INTO farmers (user_id, village_id, whatsapp_opt_in, preferred_language)
         VALUES ($1, $2, TRUE, 'hi')
         ON CONFLICT (user_id) DO UPDATE SET village_id = COALESCE(EXCLUDED.village_id, farmers.village_id)`,
        [user.id, villageId]
      );
      user.village_id = villageId;
      user.village_name = villageName ? String(villageName).trim() : null;
    }
    await client.query('COMMIT');
    return user;
  } catch (err) {
    await client.query('ROLLBACK');
    if (err.code === '23505') {
      const error = new Error('Email or phone number already exists.');
      error.statusCode = 409;
      throw error;
    }
    throw err;
  } finally {
    client.release();
  }
}

export async function loginUser({ email, phone, password }) {
  if (!process.env.JWT_SECRET) {
    const error = new Error('Server authentication is not configured (missing JWT_SECRET).');
    error.statusCode = 500;
    throw error;
  }

  let result;
  if (email) {
    const cleanEmail = String(email).trim().toLowerCase();
    result = await pool.query(
      'SELECT id, name, email, phone, password, role, COALESCE(is_active, TRUE) AS is_active, created_at FROM users WHERE LOWER(email) = LOWER($1) LIMIT 1',
      [cleanEmail]
    );
  } else {
    const rawPhone = String(phone).trim();
    const digits10 = normalizeIndianMobile(rawPhone) || rawPhone.replace(/\D/g, '').slice(-10);
    result = await pool.query(
      `SELECT id, name, email, phone, password, role, COALESCE(is_active, TRUE) AS is_active, created_at
       FROM users
       WHERE phone = $1 OR phone = $2 OR RIGHT(REGEXP_REPLACE(COALESCE(phone, ''), '[^0-9]', '', 'g'), 10) = $3
       LIMIT 1`,
      [rawPhone, digits10, digits10]
    );
  }

  if (result.rows.length === 0) {
    const error = new Error('Invalid credentials.');
    error.statusCode = 401;
    throw error;
  }

  const user = result.rows[0];
  if (!user.is_active) {
    const error = new Error('Your account has been deactivated. Contact the administrator.');
    error.statusCode = 403;
    throw error;
  }

  const isMatch = await bcrypt.compare(password, user.password);

  if (!isMatch) {
    const error = new Error('Invalid credentials.');
    error.statusCode = 401;
    throw error;
  }

  const token = jwt.sign(
    { id: user.id, role: user.role, name: user.name },
    process.env.JWT_SECRET,
    { expiresIn: process.env.JWT_EXPIRES_IN || '7d' }
  );

  // Never return the password hash
  const safeUser = {
    id: user.id,
    name: user.name,
    email: user.email,
    phone: user.phone,
    role: user.role,
    created_at: user.created_at,
  };

  if (user.role === 'farmer') {
    const fRes = await pool.query(
      `SELECT f.id AS farmer_id, f.village_id, v.name AS village_name
       FROM farmers f
       LEFT JOIN villages v ON v.id = f.village_id
       WHERE f.user_id = $1`,
      [user.id]
    );
    if (fRes.rows[0]) {
      safeUser.farmer_id = fRes.rows[0].farmer_id;
      safeUser.village_id = fRes.rows[0].village_id;
      safeUser.village_name = fRes.rows[0].village_name;
    }
  }

  return { token, user: safeUser };
}

export async function getUserById(id) {
  const result = await pool.query(
    `SELECT u.id, u.name, u.email, u.phone, u.role, u.created_at,
            f.id AS farmer_id, f.village_id, v.name AS village_name
     FROM users u
     LEFT JOIN farmers f ON f.user_id = u.id
     LEFT JOIN villages v ON v.id = f.village_id
     WHERE u.id = $1`,
    [id]
  );
  return result.rows[0] || null;
}
