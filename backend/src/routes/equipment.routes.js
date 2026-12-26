import { Router } from 'express';
import { create, list, getById, update, changeStatus } from '../controllers/equipment.controller.js';
import { authMiddleware } from '../middleware/auth.middleware.js';
import { allowRoles } from '../middleware/role.middleware.js';

const router = Router();

router.use(authMiddleware);

router.post('/', allowRoles('admin', 'manager'), create);
router.get('/', list);
router.get('/:id', getById);
router.put('/:id', allowRoles('admin', 'manager'), update);
router.patch('/:id/status', allowRoles('admin', 'manager'), changeStatus);

export default router;
