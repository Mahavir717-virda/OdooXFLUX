import { Router } from 'express';
import * as c from '../controllers/payment.controller.js';
import { authMiddleware } from '../middleware/auth.middleware.js';
import { allowRoles } from '../middleware/role.middleware.js';

const r = Router();

r.use(authMiddleware);

// Static routes before :id
r.get('/summary', allowRoles('admin', 'manager'), c.summary);
r.get('/dues', allowRoles('admin', 'manager'), c.farmerDues);
r.get('/reminders/history', allowRoles('admin', 'manager'), c.reminderHistory);
r.post('/reminders', allowRoles('admin', 'manager'), c.createReminderLog);
r.get('/farmers/:farmerId', allowRoles('admin', 'manager'), c.farmerHistory);
r.get('/invoices/:invoiceId', allowRoles('admin', 'manager'), c.history);

// Wages, subsidies, EMIs (preserved)
r.get('/wages', allowRoles('admin', 'manager'), c.wages);
r.post('/wages', allowRoles('admin', 'manager'), c.createWage);
r.put('/wages/:id/pay', allowRoles('admin', 'manager'), c.payWage);
r.get('/subsidies', allowRoles('admin', 'manager'), c.subsidies);
r.post('/subsidies', allowRoles('admin', 'manager'), c.createSubsidy);
r.put('/subsidies/:id', allowRoles('admin', 'manager'), c.updateSubsidy);
r.get('/emis', allowRoles('admin', 'manager'), c.emis);
r.post('/emis', allowRoles('admin', 'manager'), c.createEmi);
r.put('/emis/:id/pay', allowRoles('admin', 'manager'), c.payEmi);

// Scoped Operator / Farmer submissions
r.post('/submit', allowRoles('operator', 'farmer'), c.submit);
r.get('/my-submissions', allowRoles('operator', 'farmer'), c.mySubmissions);

// Core payments CRUD & controlled actions
r.get('/', allowRoles('admin', 'manager'), c.list);
r.post('/', allowRoles('admin', 'manager'), c.record);
r.get('/:id/receipt', allowRoles('admin', 'manager'), c.receiptPdf);
r.get('/:id', allowRoles('admin', 'manager'), c.details);
r.post('/:id/verify', allowRoles('admin'), c.verify);
r.post('/:id/reject', allowRoles('admin'), c.reject);
r.patch('/:id/notes', allowRoles('admin', 'manager'), c.updateNotes);
r.post('/:id/reverse', allowRoles('admin'), c.reverse);

export default r;
