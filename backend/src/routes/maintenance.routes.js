import { Router } from 'express';
import * as c from '../controllers/maintenance.controller.js';
import { authMiddleware } from '../middleware/auth.middleware.js';
import { allowRoles } from '../middleware/role.middleware.js';

const r = Router();

r.use(authMiddleware);

r.get('/upcoming', allowRoles('admin', 'manager', 'operator'), c.upcoming);
r.get('/breakdowns', allowRoles('admin', 'manager', 'operator'), c.breakdowns);
r.get('/parts', allowRoles('admin', 'manager', 'operator'), c.parts);
r.post('/parts', allowRoles('admin', 'manager'), c.addPart);
r.put('/parts/:partId', allowRoles('admin', 'manager'), c.updatePart);
r.get('/:id/affected-bookings', allowRoles('admin', 'manager', 'operator'), c.affected);
r.get('/:id/parts', allowRoles('admin', 'manager', 'operator'), c.usedParts);
r.post('/:id/parts', allowRoles('admin', 'manager'), c.usePart);
r.get('/', allowRoles('admin', 'manager', 'operator'), c.list);
r.post('/', allowRoles('admin', 'manager'), c.create);
r.put('/:id', allowRoles('admin', 'manager'), c.update);

export default r;
