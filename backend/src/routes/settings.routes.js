import { Router } from 'express';
import * as c from '../controllers/settings.controller.js';
import { authMiddleware } from '../middleware/auth.middleware.js';
import { allowRoles } from '../middleware/role.middleware.js';

const r = Router();

r.use(authMiddleware);

r.get('/', allowRoles('admin', 'manager'), c.get);
r.put('/', allowRoles('admin'), c.update);

export default r;
