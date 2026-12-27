import { Router } from 'express';
import {
  register,
  createUserByAdmin,
  login,
  me,
  logout,
  forgotPassword,
  verifyResetCode,
  resetPassword,
} from '../controllers/auth.controller.js';
import { authMiddleware } from '../middleware/auth.middleware.js';
import { allowRoles } from '../middleware/role.middleware.js';

const router = Router();

router.post('/register', register);
router.post('/users', authMiddleware, allowRoles('admin', 'manager'), createUserByAdmin);
router.post('/login', login);
router.post('/forgot-password', forgotPassword);
router.post('/verify-reset-code', verifyResetCode);
router.post('/reset-password', resetPassword);
router.get('/me', authMiddleware, me);
router.post('/logout', logout);

export default router;
