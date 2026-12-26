import { Router } from 'express';
import * as c from '../controllers/settings.controller.js';
import { authMiddleware } from '../middleware/auth.middleware.js';
import { allowRoles } from '../middleware/role.middleware.js';

const r = Router();

r.use(authMiddleware);

// General business settings
r.get('/', allowRoles('admin', 'manager'), c.get);
r.put('/', allowRoles('admin'), c.update);

// Effective-dated rental pricing
r.get('/pricing', allowRoles('admin', 'manager'), c.listPricing);
r.post('/pricing', allowRoles('admin'), c.createPricing);
r.put('/pricing/:id', allowRoles('admin'), c.updatePricing);

// Effective-dated operator wage rates
r.get('/wage-rates', allowRoles('admin', 'manager'), c.listWageRates);
r.post('/wage-rates', allowRoles('admin'), c.createWageRate);
r.put('/wage-rates/:id', allowRoles('admin'), c.updateWageRate);

// Real deposit & late fee summary
r.get('/deposits/summary', allowRoles('admin', 'manager'), c.depositSummary);

// User & Role Management (Admin / Owner only)
r.get('/users', allowRoles('admin'), c.listUsers);
r.post('/users', allowRoles('admin'), c.createUser);
r.put('/users/:id', allowRoles('admin'), c.updateUser);
r.post('/users/:id/reset-password', allowRoles('admin'), c.resetPassword);

// Read-only system audit logs (Admin / Owner only)
r.get('/audit-logs', allowRoles('admin'), c.auditLogs);

export default r;
