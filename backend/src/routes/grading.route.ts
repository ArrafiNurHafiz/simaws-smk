import { Router } from 'express';
import * as gradingController from '../controllers/grading.controller.js';
import { authenticate, requireRole } from '../middleware/auth.middleware.js';

const router = Router();

router.post('/check', authenticate, gradingController.checkSubmission);
router.post('/:assignmentId/check', authenticate, gradingController.checkSubmission);
router.get('/submissions/:submissionId', authenticate, gradingController.getSubmissionDetail);
router.get('/:assignmentId/submissions', authenticate, requireRole('GURU', 'SUPERADMIN'), gradingController.listSubmissions);

export default router;
