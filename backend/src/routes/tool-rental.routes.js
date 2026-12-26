import { Router } from 'express';
import * as c from '../controllers/tool-rental.controller.js';
import { authMiddleware } from '../middleware/auth.middleware.js';
import { allowRoles } from '../middleware/role.middleware.js';

const r = Router();

r.use(authMiddleware);

r.post('/add'), allowRoles('admin', 'manager', 'operator', 'farmer', c.add)
r.get('/overdue', allowRoles('admin', 'manager'), c.overdue);
r.get('/', allowRoles('admin', 'manager', 'operator', 'farmer'), c.list);
r.post('/checkout', allowRoles('admin', 'manager'), c.checkout);
r.post('/:id/return', allowRoles('admin', 'manager'), c.returned);

export default r;
