import express from 'express';
import cors from 'cors';
import pool from './config/db.js';
import { sendSuccess } from './utils/response.js';
import { notFoundHandler, errorHandler } from './middleware/error.middleware.js';

const app = express();

// Global middleware
app.use(cors());
app.use(express.json());

// Health check endpoint
app.get('/api/v1/health', function (req, res) {
  return sendSuccess(res, 'Server is running', {
    status: 'ok',
    timestamp: new Date().toISOString(),
  });
});

// Database health check endpoint
app.get('/api/v1/health/db', async function (req, res, next) {
  try {
    const result = await pool.query('SELECT NOW()');
    return sendSuccess(res, 'Database connection is healthy', {
      database: 'connected',
      time: result.rows[0].now,
    });
  } catch (err) {
    next(err);
  }
});

// 404 and centralized error handling
app.use(notFoundHandler);
app.use(errorHandler);

export default app;
