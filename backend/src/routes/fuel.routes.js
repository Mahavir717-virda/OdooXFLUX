import { Router } from 'express';
import * as c from '../controllers/fuel.controller.js';
import { authMiddleware } from '../middleware/auth.middleware.js';
import { allowRoles } from '../middleware/role.middleware.js';

const r = Router();

r.use(authMiddleware);

r.get('/', allowRoles('admin', 'manager'), c.list);
r.post('/', allowRoles('admin', 'manager', 'operator'), c.create);

export default r;
