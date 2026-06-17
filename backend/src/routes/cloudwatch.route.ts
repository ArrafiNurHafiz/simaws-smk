import { Router } from 'express';
import * as cloudwatchController from '../controllers/cloudwatch.controller.js';
import { authenticate } from '../middleware/auth.middleware.js';

const router = Router();

router.use(authenticate);

router.post('/metrics', cloudwatchController.putMetricData);
router.get('/metrics', cloudwatchController.getMetricData);
router.get('/alarms', cloudwatchController.listAlarms);
router.post('/alarms', cloudwatchController.createAlarm);
router.delete('/alarms/:id', cloudwatchController.deleteAlarm);
router.get('/log-groups', cloudwatchController.listLogGroups);
router.post('/log-groups', cloudwatchController.createLogGroup);
router.post('/log-groups/:groupName/log-streams', cloudwatchController.createLogStream);
router.post('/log-groups/:groupName/log-streams/:streamName/events', cloudwatchController.putLogEvents);
router.get('/log-groups/:groupName/query', cloudwatchController.queryLogs);
router.get('/dashboard', cloudwatchController.getDashboardMetrics);

export default router;
