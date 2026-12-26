import { Router } from 'express';
import * as c from '../controllers/report.controller.js';
import { authMiddleware } from '../middleware/auth.middleware.js';
import { allowRoles } from '../middleware/role.middleware.js';

const r = Router();

r.use(authMiddleware);

r.get('/dashboard', allowRoles('admin'), c.dashboard);
r.get('/analytics', allowRoles('admin'), c.fullAnalytics);
r.post('/expenses', allowRoles('admin', 'manager'), c.addExpense);
r.get('/export/pdf', allowRoles('admin'), c.exportPdf);
r.get('/export/excel', allowRoles('admin'), c.exportExcel);

export default r;
