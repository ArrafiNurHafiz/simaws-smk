import { Router } from 'express';
import multer from 'multer';
import * as assignmentController from '../controllers/assignment.controller.js';
import * as gradingController from '../controllers/grading.controller.js';
import { authenticate, requireRole } from '../middleware/auth.middleware.js';

const upload = multer({ storage: multer.memoryStorage(), limits: { fileSize: 10 * 1024 * 1024 } });
const router = Router();

router.get('/', authenticate, assignmentController.listAssignments);
router.get('/:id', authenticate, assignmentController.getAssignment);
router.get('/:id/submissions', authenticate, requireRole('GURU', 'SUPERADMIN'), assignmentController.getSubmissions);
router.get('/:id/grades/export', authenticate, requireRole('GURU', 'SUPERADMIN'), assignmentController.exportGrades);

router.post('/', authenticate, requireRole('GURU', 'SUPERADMIN'), upload.single('baseFile'), assignmentController.createAssignment);
router.post('/:assignmentId/check', authenticate, gradingController.checkSubmission);

router.put('/:id', authenticate, requireRole('GURU', 'SUPERADMIN'), upload.single('baseFile'), assignmentController.updateAssignment);
router.post('/submissions/:submissionId/grade', authenticate, requireRole('GURU', 'SUPERADMIN'), assignmentController.gradeSubmission);

router.delete('/:id', authenticate, requireRole('GURU', 'SUPERADMIN'), assignmentController.deleteAssignment);
router.patch('/:id', authenticate, requireRole('GURU', 'SUPERADMIN'), assignmentController.togglePublish);

export default router;
