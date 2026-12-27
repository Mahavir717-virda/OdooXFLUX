import { Router } from 'express';
import { authMiddleware } from '../middleware/auth.middleware.js';
import { chat } from '../controllers/ai.controller.js';

const router = Router();

// All authenticated users (admin, owner, manager, operator, farmer) can use the knowledge assistant.
router.post('/chat', authMiddleware, chat);

export default router;
