import express from 'express';
import cors from 'cors';
import pool from './config/db.js';
import { sendSuccess } from './utils/response.js';
import { notFoundHandler, errorHandler } from './middleware/error.middleware.js';

import authRoutes from './routes/auth.routes.js';
import villageRoutes from './routes/village.routes.js';
import farmerRoutes from './routes/farmer.routes.js';
import operatorRoutes from './routes/operator.routes.js';
import equipmentRoutes from './routes/equipment.routes.js';
import bookingRoutes from './routes/booking.routes.js';
import schedulingRoutes from './routes/scheduling.routes.js';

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

// API Routes
app.use('/api/v1/auth', authRoutes);
app.use('/api/v1/villages', villageRoutes);
app.use('/api/v1/farmers', farmerRoutes);
app.use('/api/v1/operators', operatorRoutes);
app.use('/api/v1/equipment', equipmentRoutes);
app.use('/api/v1/bookings', bookingRoutes);
app.use('/api/v1/scheduling', schedulingRoutes);

// 404 and centralized error handling
app.use(notFoundHandler);
app.use(errorHandler);

export default app;
