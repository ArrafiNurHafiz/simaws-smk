import { Router } from 'express';
import * as sqsController from '../controllers/sqs.controller.js';
import { authenticate } from '../middleware/auth.middleware.js';

const router = Router();

router.use(authenticate);

router.get('/queues', sqsController.listQueues);
router.post('/queues', sqsController.createQueue);
router.delete('/queues/:id', sqsController.deleteQueue);
router.post('/queues/:id/send', sqsController.sendMessage);
router.post('/queues/:id/receive', sqsController.receiveMessages);
router.post('/queues/:id/delete-message', sqsController.deleteMessage);
router.post('/queues/:id/purge', sqsController.purgeQueue);
router.get('/queues/:id/attributes', sqsController.getQueueAttributes);
router.get('/queues/:id/metrics', sqsController.getQueueMetrics);

router.get('/topics', sqsController.listTopics);
router.post('/topics', sqsController.createTopic);
router.post('/topics/:arn/subscribe', sqsController.subscribe);
router.post('/topics/:arn/publish', sqsController.publishToTopic);
router.get('/topics/:arn/subscriptions', sqsController.listSubscriptions);
router.delete('/topics/:arn/subscriptions/:subArn', sqsController.unsubscribe);

export default router;
