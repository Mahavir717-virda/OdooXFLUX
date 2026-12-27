import bcrypt from 'bcrypt';
import crypto from 'crypto';
import jwt from 'jsonwebtoken';
import pool from '../config/db.js';
import { normalizeIndianMobile } from '../utils/validate.js';
import { isSmtpConfigured, sendPasswordResetCodeEmail } from './email.service.js';

const SALT_ROUNDS = 10;
const RESET_CODE_EXPIRY_MINUTES = 10;
const RESET_CODE_MAX_ATTEMPTS = 5;
const RESET_CODE_COOLDOWN_SECONDS = 60;

function hashResetCode(email, code) {
  const secret = process.env.JWT_SECRET || 'dharti-reset-fallback';
  return crypto
    .createHmac('sha256', secret)
    .update(`${String(email).trim().toLowerCase()}:${String(code).trim()}`)
    .digest('hex');
}

function safeHexEqual(a, b) {
  const bufA = Buffer.from(String(a || ''), 'hex');
  const bufB = Buffer.from(String(b || ''), 'hex');
  if (bufA.length === 0 || bufA.length !== bufB.length) return false;
  return crypto.timingSafeEqual(bufA, bufB);
}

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

export async function requestPasswordResetCode(rawEmail) {
  const email = String(rawEmail || '').trim().toLowerCase();

  if (!isSmtpConfigured()) {
    throw Object.assign(
      new Error(
        'SMTP email is not configured on the server. Set SMTP_HOST, SMTP_PORT, SMTP_USER, and SMTP_PASS in backend/.env.'
      ),
      { statusCode: 503 }
    );
  }

  // Cooldown check per email (prevents spamming SMTP)
  const recent = await pool.query(
    `SELECT EXTRACT(EPOCH FROM (CURRENT_TIMESTAMP - created_at)) AS age_seconds
     FROM password_reset_codes
     WHERE LOWER(email) = LOWER($1)
     ORDER BY created_at DESC
     LIMIT 1`,
    [email]
  );
  if (recent.rows[0] && Number(recent.rows[0].age_seconds) < RESET_CODE_COOLDOWN_SECONDS) {
    const waitSec = Math.max(1, Math.ceil(RESET_CODE_COOLDOWN_SECONDS - Number(recent.rows[0].age_seconds)));
    throw Object.assign(
      new Error(`Please wait ${waitSec} seconds before requesting another verification code.`),
      { statusCode: 429 }
    );
  }

  const genericMessage =
    'If an account exists with this email, a 6-digit verification code has been sent.';

  const userRes = await pool.query(
    `SELECT id, name, email, COALESCE(is_active, TRUE) AS is_active
     FROM users
     WHERE LOWER(email) = LOWER($1)
     LIMIT 1`,
    [email]
  );
  const user = userRes.rows[0];
  if (!user || !user.is_active) {
    return { message: genericMessage, expires_in_minutes: RESET_CODE_EXPIRY_MINUTES };
  }

  const code = String(crypto.randomInt(100000, 1000000));
  const codeHash = hashResetCode(email, code);

  // Invalidate any previous unused codes for this user, then insert the fresh code
  const client = await pool.connect();
  let insertedId = null;
  try {
    await client.query('BEGIN');
    await client.query(
      'UPDATE password_reset_codes SET used_at = CURRENT_TIMESTAMP WHERE user_id = $1 AND used_at IS NULL',
      [user.id]
    );
    const ins = await client.query(
      `INSERT INTO password_reset_codes (user_id, email, code_hash, expires_at)
       VALUES ($1, $2, $3, CURRENT_TIMESTAMP + ($4 || ' minutes')::interval)
       RETURNING id`,
      [user.id, email, codeHash, String(RESET_CODE_EXPIRY_MINUTES)]
    );
    insertedId = ins.rows[0].id;
    await client.query('COMMIT');
  } catch (err) {
    await client.query('ROLLBACK');
    throw err;
  } finally {
    client.release();
  }

  try {
    await sendPasswordResetCodeEmail({
      to: user.email,
      name: user.name,
      code,
      expiresMinutes: RESET_CODE_EXPIRY_MINUTES,
    });
  } catch (sendErr) {
    // Do not leave a dead unused code behind if SMTP fails
    await pool.query(
      'UPDATE password_reset_codes SET used_at = CURRENT_TIMESTAMP WHERE id = $1',
      [insertedId]
    ).catch(() => {});
    throw sendErr;
  }

  return {
    message: genericMessage,
    expires_in_minutes: RESET_CODE_EXPIRY_MINUTES,
    resend_after_seconds: RESET_CODE_COOLDOWN_SECONDS,
  };
}

export async function verifyPasswordResetCode({ email: rawEmail, code: rawCode }) {
  const email = String(rawEmail || '').trim().toLowerCase();
  const code = String(rawCode || '').trim();

  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const row = (
      await client.query(
        `SELECT id, code_hash, attempts, expires_at, used_at
         FROM password_reset_codes
         WHERE LOWER(email) = LOWER($1) AND used_at IS NULL
         ORDER BY created_at DESC, id DESC
         LIMIT 1
         FOR UPDATE`,
        [email]
      )
    ).rows[0];

    if (!row) {
      await client.query('ROLLBACK');
      throw Object.assign(new Error('Invalid or expired verification code. Please request a new one.'), {
        statusCode: 400,
      });
    }

    if (new Date(row.expires_at).getTime() <= Date.now()) {
      await client.query('UPDATE password_reset_codes SET used_at = CURRENT_TIMESTAMP WHERE id = $1', [row.id]);
      await client.query('COMMIT');
      throw Object.assign(new Error('Verification code has expired. Please request a new code.'), {
        statusCode: 400,
      });
    }

    if (row.attempts >= RESET_CODE_MAX_ATTEMPTS) {
      await client.query('UPDATE password_reset_codes SET used_at = CURRENT_TIMESTAMP WHERE id = $1', [row.id]);
      await client.query('COMMIT');
      throw Object.assign(new Error('Too many failed attempts. Please request a new code.'), {
        statusCode: 429,
      });
    }

    const expectedHash = hashResetCode(email, code);
    if (!safeHexEqual(row.code_hash, expectedHash)) {
      const nextAttempts = row.attempts + 1;
      const exhausted = nextAttempts >= RESET_CODE_MAX_ATTEMPTS;
      await client.query(
        `UPDATE password_reset_codes
         SET attempts = $1,
             used_at = CASE WHEN $2 THEN CURRENT_TIMESTAMP ELSE NULL END
         WHERE id = $3`,
        [nextAttempts, exhausted, row.id]
      );
      await client.query('COMMIT');
      const remaining = Math.max(0, RESET_CODE_MAX_ATTEMPTS - nextAttempts);
      throw Object.assign(
        new Error(
          exhausted
            ? 'Too many incorrect attempts. Please request a new verification code.'
            : `Incorrect verification code. ${remaining} attempt${remaining === 1 ? '' : 's'} remaining.`
        ),
        { statusCode: exhausted ? 429 : 400 }
      );
    }

    await client.query('COMMIT');
    return { verified: true };
  } catch (err) {
    await client.query('ROLLBACK').catch(() => {});
    throw err;
  } finally {
    client.release();
  }
}

export async function resetPasswordWithCode({ email: rawEmail, code: rawCode, newPassword }) {
  const email = String(rawEmail || '').trim().toLowerCase();
  const code = String(rawCode || '').trim();

  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const row = (
      await client.query(
        `SELECT id, user_id, code_hash, attempts, expires_at, used_at
         FROM password_reset_codes
         WHERE LOWER(email) = LOWER($1) AND used_at IS NULL
         ORDER BY created_at DESC, id DESC
         LIMIT 1
         FOR UPDATE`,
        [email]
      )
    ).rows[0];

    if (!row) {
      await client.query('ROLLBACK');
      throw Object.assign(new Error('Invalid or expired verification code. Please request a new one.'), {
        statusCode: 400,
      });
    }

    if (new Date(row.expires_at).getTime() <= Date.now()) {
      await client.query('UPDATE password_reset_codes SET used_at = CURRENT_TIMESTAMP WHERE id = $1', [row.id]);
      await client.query('COMMIT');
      throw Object.assign(new Error('Verification code has expired. Please request a new code.'), {
        statusCode: 400,
      });
    }

    if (row.attempts >= RESET_CODE_MAX_ATTEMPTS) {
      await client.query('UPDATE password_reset_codes SET used_at = CURRENT_TIMESTAMP WHERE id = $1', [row.id]);
      await client.query('COMMIT');
      throw Object.assign(new Error('Too many failed attempts. Please request a new code.'), {
        statusCode: 429,
      });
    }

    const expectedHash = hashResetCode(email, code);
    if (!safeHexEqual(row.code_hash, expectedHash)) {
      const nextAttempts = row.attempts + 1;
      const exhausted = nextAttempts >= RESET_CODE_MAX_ATTEMPTS;
      await client.query(
        `UPDATE password_reset_codes
         SET attempts = $1,
             used_at = CASE WHEN $2 THEN CURRENT_TIMESTAMP ELSE NULL END
         WHERE id = $3`,
        [nextAttempts, exhausted, row.id]
      );
      await client.query('COMMIT');
      throw Object.assign(
        new Error(
          exhausted
            ? 'Too many incorrect attempts. Please request a new verification code.'
            : 'Incorrect verification code.'
        ),
        { statusCode: exhausted ? 429 : 400 }
      );
    }

    const hashedPassword = await bcrypt.hash(newPassword, SALT_ROUNDS);
    await client.query('UPDATE users SET password = $1 WHERE id = $2', [hashedPassword, row.user_id]);
    await client.query('UPDATE password_reset_codes SET used_at = CURRENT_TIMESTAMP WHERE user_id = $1 AND used_at IS NULL', [
      row.user_id,
    ]);

    await client.query('COMMIT');
    return { reset: true };
  } catch (err) {
    await client.query('ROLLBACK').catch(() => {});
    throw err;
  } finally {
    client.release();
  }
}
