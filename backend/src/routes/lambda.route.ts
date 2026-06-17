import { Router } from 'express';
import * as lambdaController from '../controllers/lambda.controller.js';
import { authenticate } from '../middleware/auth.middleware.js';

const router = Router();

router.use(authenticate);

router.get('/', lambdaController.listFunctions);
router.post('/', lambdaController.createFunction);
router.get('/:id', lambdaController.getFunction);
router.post('/:id/invoke', lambdaController.invokeFunction);
router.put('/:id/code', lambdaController.updateCode);
router.post('/:id/versions', lambdaController.publishVersion);
router.delete('/:id', lambdaController.deleteFunction);
router.get('/:id/logs', lambdaController.getLogs);
router.get('/:id/metrics', lambdaController.getMetrics);

export default router;
