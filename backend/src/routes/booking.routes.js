import { Router } from 'express';
import * as controller from '../controllers/booking.controller.js';
import { authMiddleware } from '../middleware/auth.middleware.js';
import { allowRoles } from '../middleware/role.middleware.js';

const router = Router();

router.use(authMiddleware);

router.get('/catalog', allowRoles('admin', 'manager', 'operator', 'farmer'), controller.catalog);
router.get('/pending', allowRoles('admin', 'manager', 'operator'), controller.pending);
router.get('/', allowRoles('admin', 'manager', 'operator', 'farmer'), controller.list);
router.post('/bulk', allowRoles('admin', 'manager'), controller.createBulk);
router.post('/', allowRoles('admin', 'manager', 'farmer'), controller.create);
router.get('/:id', allowRoles('admin', 'manager', 'operator', 'farmer'), controller.getById);
router.put('/:id', allowRoles('admin', 'manager', 'farmer'), controller.update);
router.post('/:id/cancel', allowRoles('admin', 'manager', 'farmer'), controller.cancel);
router.put('/:id/priority', allowRoles('admin', 'manager'), controller.priority);

export default router;
