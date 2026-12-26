import { Router } from 'express';
import { create, list, getById, changeStatus } from '../controllers/operator.controller.js';
import { authMiddleware } from '../middleware/auth.middleware.js';
import { allowRoles } from '../middleware/role.middleware.js';

const router = Router();

router.use(authMiddleware);

router.post('/', allowRoles('admin', 'manager'), create);
router.get('/', allowRoles('admin', 'manager', 'operator'), list);
router.get('/:id', allowRoles('admin', 'manager', 'operator'), getById);
router.patch('/:id/status', allowRoles('admin', 'manager', 'operator'), changeStatus);

export default router;
