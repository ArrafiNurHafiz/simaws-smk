import { Router } from 'express';
import * as classController from '../controllers/class.controller.js';
import { authenticate, requireRole } from '../middleware/auth.middleware.js';

const router = Router();

router.get('/', authenticate, classController.listClasses);
router.get('/my', authenticate, classController.listClasses);
router.get('/teachers', authenticate, classController.listTeachers);
router.get('/:id', authenticate, classController.getClass);
router.get('/:id/members', authenticate, classController.getMembers);
router.get('/:id/progress', authenticate, requireRole('GURU', 'SUPERADMIN'), classController.getClassProgress);
router.post('/', authenticate, requireRole('GURU', 'SUPERADMIN'), classController.createClass);
router.post('/join', authenticate, requireRole('SISWA'), classController.joinByCode);
router.post('/:id/members', authenticate, requireRole('GURU', 'SUPERADMIN'), classController.addMember);
router.put('/:id', authenticate, requireRole('GURU', 'SUPERADMIN'), classController.updateClass);
router.delete('/:id', authenticate, requireRole('SUPERADMIN'), classController.deleteClass);
router.delete('/:id/members/:userId', authenticate, requireRole('GURU', 'SUPERADMIN'), classController.removeMember);

export default router;
