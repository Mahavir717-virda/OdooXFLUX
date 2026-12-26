import { Router } from 'express';
import { register, createUserByAdmin, login, me, logout } from '../controllers/auth.controller.js';
import { authMiddleware } from '../middleware/auth.middleware.js';
import { allowRoles } from '../middleware/role.middleware.js';

const router = Router();

router.post('/register', register);
router.post('/users', authMiddleware, allowRoles('admin', 'manager'), createUserByAdmin);
router.post('/login', login);
router.get('/me', authMiddleware, me);
router.post('/logout', logout);

export default router;
