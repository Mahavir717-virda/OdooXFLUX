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
import workRoutes from './routes/work.routes.js';
import toolRentalRoutes from './routes/tool-rental.routes.js';
import fuelRoutes from './routes/fuel.routes.js';
import maintenanceRoutes from './routes/maintenance.routes.js';
import billingRoutes from './routes/billing.routes.js';
import paymentRoutes from './routes/payment.routes.js';
import reportRoutes from './routes/report.routes.js';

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
app.use('/api/v1/work', workRoutes);
app.use('/api/v1/tool-rentals', toolRentalRoutes);
app.use('/api/v1/fuel', fuelRoutes);
app.use('/api/v1/maintenance', maintenanceRoutes);
app.use('/api/v1/billing', billingRoutes);
app.use('/api/v1/payments', paymentRoutes);
app.use('/api/v1/reports', reportRoutes);

// 404 and centralized error handling
app.use(notFoundHandler);
app.use(errorHandler);

export default app;
