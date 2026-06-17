import { Router } from 'express';
import * as moduleController from '../controllers/module.controller.js';
import { authenticate, requireRole } from '../middleware/auth.middleware.js';

const router = Router();

router.get('/', authenticate, moduleController.listModules);
router.get('/progress', authenticate, moduleController.getProgress);
router.get('/:id', authenticate, moduleController.getModule);

router.post('/', authenticate, requireRole('GURU', 'SUPERADMIN'), moduleController.createModule);
router.put('/:id', authenticate, requireRole('GURU', 'SUPERADMIN'), moduleController.updateModule);
router.delete('/:id', authenticate, requireRole('GURU', 'SUPERADMIN'), moduleController.deleteModule);
router.post('/:id/publish', authenticate, requireRole('GURU', 'SUPERADMIN'), moduleController.togglePublish);

export default router;
