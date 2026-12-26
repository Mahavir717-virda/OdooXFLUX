import bcrypt from 'bcrypt';
import jwt from 'jsonwebtoken';
import pool from '../config/db.js';

const SALT_ROUNDS = 10;

export async function registerUser({ name, email, phone, password, role }) {
  const hashedPassword = await bcrypt.hash(password, SALT_ROUNDS);
  const client = await pool.connect();

  const query = `
    INSERT INTO users (name, email, phone, password, role)
    VALUES ($1, $2, $3, $4, $5)
    RETURNING id, name, email, phone, role, created_at
  `;

  try {
    await client.query('BEGIN');
    const result = await client.query(query, [
      name,
      email || null,
      phone || null,
      hashedPassword,
      role,
    ]);
    const user = result.rows[0];
    if (role === 'farmer') {
      await client.query(
        'INSERT INTO farmers (user_id) VALUES ($1) ON CONFLICT (user_id) DO NOTHING',
        [user.id]
      );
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
  const query = email
    ? 'SELECT id, name, email, phone, password, role, COALESCE(is_active, TRUE) AS is_active, created_at FROM users WHERE email = $1'
    : 'SELECT id, name, email, phone, password, role, COALESCE(is_active, TRUE) AS is_active, created_at FROM users WHERE phone = $1';

  const identifier = email || phone;
  const result = await pool.query(query, [identifier]);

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

  return { token, user: safeUser };
}

export async function getUserById(id) {
  const result = await pool.query(
    'SELECT id, name, email, phone, role, created_at FROM users WHERE id = $1',
    [id]
  );
  return result.rows[0] || null;
}
