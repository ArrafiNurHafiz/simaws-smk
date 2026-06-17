import { Router } from 'express';
import * as rdsController from '../controllers/rds.controller.js';
import { authenticate } from '../middleware/auth.middleware.js';

const router = Router();

router.use(authenticate);

router.get('/', rdsController.listInstances);
router.post('/', rdsController.createInstance);
router.get('/:id', rdsController.getInstance);
router.post('/:id/start', rdsController.startInstance);
router.post('/:id/stop', rdsController.stopInstance);
router.delete('/:id', rdsController.terminateInstance);
router.post('/:id/snapshot', rdsController.createSnapshot);
router.post('/:id/restore/:snapshotId', rdsController.restoreFromSnapshot);
router.post('/:id/query', rdsController.executeQuery);
router.get('/:id/metrics', rdsController.getMetrics);

export default router;
