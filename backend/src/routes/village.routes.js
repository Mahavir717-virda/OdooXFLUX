import { Router } from 'express';
import { create, list, update, listFarmers } from '../controllers/village.controller.js';
import { authMiddleware } from '../middleware/auth.middleware.js';
import { allowRoles } from '../middleware/role.middleware.js';

const router = Router();

router.use(authMiddleware);

router.post('/', allowRoles('admin', 'manager'), create);
router.get('/', list);
router.put('/:id', allowRoles('admin', 'manager'), update);
router.get('/:id/farmers', allowRoles('admin', 'manager', 'operator'), listFarmers);

export default router;
