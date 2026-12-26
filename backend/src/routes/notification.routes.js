import { Router } from 'express';
import * as c from '../controllers/notification.controller.js';
import { authMiddleware } from '../middleware/auth.middleware.js';
import { allowRoles } from '../middleware/role.middleware.js';

const router = Router();

// Public Meta WhatsApp Cloud API webhook verification & delivery status callbacks.
router.get('/webhook', c.verifyWebhook);
router.post('/webhook', c.handleWebhook);

// Authenticated admin/manager notification management.
router.use(authMiddleware);
router.get('/', allowRoles('admin', 'manager'), c.list);
router.post('/:id/retry', allowRoles('admin', 'manager'), c.retry);
router.post('/reminders/:invoiceId', allowRoles('admin', 'manager'), c.sendPaymentReminder);

export default router;
