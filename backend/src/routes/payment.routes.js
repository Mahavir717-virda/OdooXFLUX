import { Router } from 'express';
import * as c from '../controllers/payment.controller.js';
import { authMiddleware } from '../middleware/auth.middleware.js';
import { allowRoles } from '../middleware/role.middleware.js';

const r = Router();

r.use(authMiddleware);

r.get('/', allowRoles('admin', 'manager'), c.list);
r.post('/', allowRoles('admin', 'manager'), c.record);
r.get('/invoices/:invoiceId', allowRoles('admin', 'manager'), c.history);
r.get('/wages', allowRoles('admin', 'manager'), c.wages);
r.post('/wages', allowRoles('admin', 'manager'), c.createWage);
r.put('/wages/:id/pay', allowRoles('admin', 'manager'), c.payWage);
r.get('/subsidies', allowRoles('admin', 'manager'), c.subsidies);
r.post('/subsidies', allowRoles('admin', 'manager'), c.createSubsidy);
r.put('/subsidies/:id', allowRoles('admin', 'manager'), c.updateSubsidy);

export default r;
