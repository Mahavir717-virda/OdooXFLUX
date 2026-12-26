import { Router } from 'express';
import { create, list, getById, update, bookings, updateConsent, auditLogs } from '../controllers/farmer.controller.js';
import { authMiddleware } from '../middleware/auth.middleware.js';
import { allowRoles } from '../middleware/role.middleware.js';

const router = Router();

router.use(authMiddleware);

router.post('/', allowRoles('admin', 'manager'), create);
router.get('/', allowRoles('admin', 'manager', 'operator', 'farmer'), list);
router.get('/:id', allowRoles('admin', 'manager', 'operator', 'farmer'), getById);
router.put('/:id', allowRoles('admin', 'manager'), update);
router.patch('/:id/whatsapp-consent', allowRoles('admin', 'manager', 'farmer'), updateConsent);
router.get('/:id/bookings', allowRoles('admin', 'manager', 'operator', 'farmer'), bookings);
router.get('/:id/audit-logs', allowRoles('admin'), auditLogs);

export default router;
