import path from 'path';
import express from 'express';
import cors from 'cors';
import pool from './config/db.js';
import { sendSuccess } from './utils/response.js';
import { notFoundHandler, errorHandler } from './middleware/error.middleware.js';

import authRoutes from './routes/auth.routes.js';
import villageRoutes from './routes/village.routes.js';
import farmerRoutes from './routes/farmer.routes.js';
import fieldRoutes from './routes/field.routes.js';
import operatorRoutes from './routes/operator.routes.js';
import equipmentRoutes from './routes/equipment.routes.js';
import groupRoutes from './routes/group.routes.js';
import bookingRoutes from './routes/booking.routes.js';
import schedulingRoutes from './routes/scheduling.routes.js';
import workRoutes from './routes/work.routes.js';
import toolRentalRoutes from './routes/tool-rental.routes.js';
import fuelRoutes from './routes/fuel.routes.js';
import maintenanceRoutes from './routes/maintenance.routes.js';
import billingRoutes from './routes/billing.routes.js';
import paymentRoutes from './routes/payment.routes.js';
import reportRoutes from './routes/report.routes.js';
import notificationRoutes from './routes/notification.routes.js';
import settingsRoutes from './routes/settings.routes.js';
import exotelRoutes from './voice/exotel.routes.js';
import voiceTestRoutes from './voice/voice-test.routes.js';

const app = express();

// Environment-based CORS configuration
const DEV_ORIGINS = [
  'http://localhost:5173',
  'http://127.0.0.1:5173',
  'http://localhost:4173',
  'http://127.0.0.1:4173',
  'http://localhost:5000',
  'http://127.0.0.1:5000',
];
const envOrigins = [
  ...(process.env.CORS_ORIGINS ? process.env.CORS_ORIGINS.split(',') : []),
  ...(process.env.FRONTEND_URL ? [process.env.FRONTEND_URL] : []),
  ...(process.env.PUBLIC_BASE_URL ? [process.env.PUBLIC_BASE_URL] : []),
]
  .map((o) => o.trim().replace(/\/+$/, ''))
  .filter(Boolean);
const allowedOrigins =
  process.env.NODE_ENV === 'production'
    ? new Set(envOrigins)
    : new Set([...DEV_ORIGINS, ...envOrigins]);

// Global middleware
app.use(
  cors({
    origin(origin, callback) {
      // Allow non-browser requests (no Origin header) and explicitly allowed origins.
      if (!origin || allowedOrigins.has(origin)) {
        return callback(null, true);
      }
      const corsErr = new Error(`Origin ${origin} is not allowed by CORS.`);
      corsErr.statusCode = 403;
      return callback(corsErr);
    },
    credentials: true,
  })
);
app.use(
  express.json({
    limit: '10mb',
    verify(req, _res, buf) {
      if (req.originalUrl && req.originalUrl.includes('/notifications/webhook')) {
        req.rawBody = buf;
      }
    },
  })
);
app.use(express.urlencoded({ extended: false }));
app.use('/uploads', express.static(path.resolve('uploads')));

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
app.use('/api/v1/fields', fieldRoutes);
app.use('/api/v1/groups', groupRoutes);
app.use('/api/v1/operators', operatorRoutes);
app.use('/api/v1/equipment', equipmentRoutes);
app.use('/api/v1/bookings', bookingRoutes);
app.use('/api/v1/scheduling', schedulingRoutes);
app.use('/api/v1/work', workRoutes);
app.use('/api/v1/tool-rentals', toolRentalRoutes);
app.use('/api/v1/fuel', fuelRoutes);
app.use('/api/v1/maintenance', maintenanceRoutes);
app.use('/api/v1/billing', billingRoutes);
app.use('/api/v1/payments', paymentRoutes);
app.use('/api/v1/reports', reportRoutes);
app.use('/api/v1/notifications', notificationRoutes);
app.use('/api/v1/settings', settingsRoutes);
app.use('/api/v1/voice/exotel', exotelRoutes);
if (process.env.NODE_ENV !== 'production') {
  app.use('/api/v1/voice/test', voiceTestRoutes);
}

// 404 and centralized error handling
app.use(notFoundHandler);
app.use(errorHandler);

export default app;
