import { Router } from 'express';
import * as c from '../controllers/billing.controller.js';
import { authMiddleware } from '../middleware/auth.middleware.js';
import { allowRoles } from '../middleware/role.middleware.js';

const r = Router();

r.use(authMiddleware);

r.get('/dues', allowRoles('admin', 'manager'), c.dues);
r.get('/reminders', allowRoles('admin', 'manager'), c.reminders);
r.get('/', allowRoles('admin', 'manager'), c.list);
r.post('/bookings/:bookingId', allowRoles('admin', 'manager'), c.bookingInvoice);
r.post('/tool-rentals/:rentalId', allowRoles('admin', 'manager'), c.toolInvoice);
r.get('/:id', allowRoles('admin', 'manager'), c.get);

export default r;
