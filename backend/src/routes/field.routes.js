import { Router } from 'express';
import { list, create, remove } from '../controllers/field.controller.js';
import { authMiddleware } from '../middleware/auth.middleware.js';
import { allowRoles } from '../middleware/role.middleware.js';

const router = Router();

router.use(authMiddleware);

router.get('/', allowRoles('admin', 'manager', 'operator', 'farmer'), list);
router.post('/', allowRoles('admin', 'manager', 'farmer'), create);
router.delete('/:id', allowRoles('admin', 'manager', 'farmer'), remove);

export default router;
