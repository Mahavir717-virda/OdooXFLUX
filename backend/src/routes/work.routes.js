import { Router } from 'express';
import * as c from '../controllers/work.controller.js';
import { authMiddleware } from '../middleware/auth.middleware.js';
import { allowRoles } from '../middleware/role.middleware.js';

const r = Router();

r.use(authMiddleware);

r.get('/', allowRoles('admin', 'manager', 'operator', 'farmer'), c.list);
r.get('/assigned', allowRoles('operator'), c.assigned);
r.get('/:bookingId', allowRoles('admin', 'manager', 'operator', 'farmer'), c.details);
r.post('/:bookingId/start', allowRoles('operator'), c.start);
r.put('/:bookingId', allowRoles('operator'), c.update);
r.post('/:bookingId/photo', allowRoles('operator', 'admin', 'manager'), c.uploadPhoto);
r.post('/:bookingId/complete', allowRoles('operator'), c.complete);
r.post('/:bookingId/confirm', allowRoles('admin', 'manager', 'farmer'), c.confirm);

export default r;
