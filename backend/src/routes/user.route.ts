import { Router } from 'express';
import multer from 'multer';
import * as userController from '../controllers/user.controller.js';
import { authenticate, requireRole } from '../middleware/auth.middleware.js';

const router = Router();
const upload = multer({ storage: multer.memoryStorage(), limits: { fileSize: 5 * 1024 * 1024 } });

router.get('/', authenticate, requireRole('SUPERADMIN', 'GURU'), userController.listUsers);
router.get('/me', authenticate, userController.getProfile);
router.put('/me', authenticate, userController.updateProfile);
router.get('/export', authenticate, requireRole('SUPERADMIN', 'GURU'), userController.exportExcel);
router.get('/stats/:id', authenticate, requireRole('GURU'), userController.getStudentStats);
router.get('/:id', authenticate, requireRole('SUPERADMIN', 'GURU'), userController.getUser);
router.post('/', authenticate, requireRole('SUPERADMIN'), userController.createUser);
router.put('/:id', authenticate, requireRole('SUPERADMIN'), userController.updateUser);
router.delete('/:id', authenticate, requireRole('SUPERADMIN'), userController.deleteUser);
router.post('/:id/reset-password', authenticate, requireRole('SUPERADMIN', 'GURU'), userController.resetPassword);
router.post('/import', authenticate, requireRole('SUPERADMIN'), upload.single('file'), userController.importCsv);

export default router;
