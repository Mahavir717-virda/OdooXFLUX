import { Router } from 'express';
import * as c from '../controllers/group.controller.js';
import { authMiddleware } from '../middleware/auth.middleware.js';
import { allowRoles } from '../middleware/role.middleware.js';

const router = Router();

router.use(authMiddleware);
router.use(allowRoles('admin', 'manager'));

router.get('/', c.list);
router.post('/', c.create);
router.put('/:id', c.update);
router.delete('/:id', c.remove);
router.post('/:id/members', c.addMember);
router.delete('/:id/members/:farmerId', c.removeMember);
router.put('/:id/rates', c.upsertRate);
router.delete('/:id/rates/:overrideId', c.removeRate);

export default router;
