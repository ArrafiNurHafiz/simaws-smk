import { Router } from 'express';
import * as ec2Controller from '../controllers/ec2.controller.js';
import { authenticate } from '../middleware/auth.middleware.js';

const router = Router();

router.use(authenticate);

router.get('/', ec2Controller.listInstances);
router.post('/', ec2Controller.launchInstance);
router.get('/:id', ec2Controller.getInstance);
router.post('/:id/start', ec2Controller.startInstance);
router.post('/:id/stop', ec2Controller.stopInstance);
router.post('/:id/reboot', ec2Controller.rebootInstance);
router.delete('/:id', ec2Controller.terminateInstance);
router.get('/:id/stats', ec2Controller.getInstanceStats);
router.get('/:id/console', ec2Controller.getConsoleOutput);
router.post('/:id/elastic-ip', ec2Controller.assignElasticIp);

router.get('/security-groups', ec2Controller.listSecurityGroups);
router.post('/security-groups', ec2Controller.createSecurityGroup);

router.get('/amis', ec2Controller.listAmis);
router.get('/instance-types', ec2Controller.listInstanceTypes);

export default router;
