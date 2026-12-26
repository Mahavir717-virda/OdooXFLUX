import { Router } from 'express';
import * as c from '../controllers/billing.controller.js';
import { authMiddleware } from '../middleware/auth.middleware.js';
import { allowRoles } from '../middleware/role.middleware.js';

const r = Router();

r.use(authMiddleware);

// Static routes before :id
r.get('/summary', allowRoles('admin', 'manager', 'farmer'), c.summary);
r.get('/dues', allowRoles('admin', 'manager'), c.dues);
r.get('/reminders', allowRoles('admin', 'manager'), c.reminders);

// List & generate
r.get('/', allowRoles('admin', 'manager', 'farmer'), c.list);
r.post('/bookings/:bookingId', allowRoles('admin', 'manager'), c.bookingInvoice);
r.post('/tool-rentals/:rentalId', allowRoles('admin', 'manager'), c.toolInvoice);

// Single invoice actions
r.get('/:id/pdf', allowRoles('admin', 'manager', 'farmer'), c.downloadPdf);
r.get('/:id', allowRoles('admin', 'manager', 'farmer'), c.get);
r.put('/:id', allowRoles('admin', 'manager'), c.updateDraft);
r.post('/:id/finalize', allowRoles('admin', 'manager'), c.finalize);
r.post('/:id/adjust', allowRoles('admin'), c.adjust);
r.post('/:id/cancel', allowRoles('admin', 'manager'), c.cancel);

export default r;
