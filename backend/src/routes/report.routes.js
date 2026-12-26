import { Router } from 'express';
import { dashboard } from '../controllers/report.controller.js';
import { authMiddleware } from '../middleware/auth.middleware.js';
import { allowRoles } from '../middleware/role.middleware.js';

const r = Router();

r.use(authMiddleware);

r.get('/dashboard', allowRoles('admin'), dashboard);

export default r;
