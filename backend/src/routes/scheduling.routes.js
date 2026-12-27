import { Router } from 'express';
import * as controller from '../controllers/scheduling.controller.js';
import { authMiddleware } from '../middleware/auth.middleware.js';
import { allowRoles } from '../middleware/role.middleware.js';

const router = Router();

router.use(authMiddleware);

router.get('/assignments', allowRoles('admin', 'manager', 'operator'), controller.assignments);
router.get('/availability/equipment', allowRoles('admin', 'manager', 'operator'), controller.equipment);
router.get('/availability/operators', allowRoles('admin', 'manager', 'operator'), controller.operators);
router.get('/summary', allowRoles('admin', 'manager', 'operator'), controller.summary);
router.get('/operators-summary', allowRoles('admin', 'manager', 'operator'), controller.operatorsSummary);
router.get('/fleet-summary', allowRoles('admin', 'manager', 'operator', 'farmer'), controller.fleetSummary);
router.get('/travel-times', allowRoles('admin', 'manager', 'operator'), controller.travelTimes);
router.put('/travel-times', allowRoles('admin', 'manager'), controller.saveTravelTime);
router.post('/assignments', allowRoles('admin', 'manager'), controller.assign);
router.get('/rainfall', allowRoles('admin', 'manager', 'operator'), controller.listRainfall);
router.post('/rainfall', allowRoles('admin', 'manager'), controller.recordRainfall);
router.get('/rainfall/summary', allowRoles('admin', 'manager', 'operator'), controller.rainfallSummary);

export default router;
