import { Router } from 'express';
import * as vpcController from '../controllers/vpc.controller.js';
import { authenticate } from '../middleware/auth.middleware.js';

const router = Router();

router.use(authenticate);

router.get('/', vpcController.listVpcs);
router.post('/', vpcController.createVpc);
router.get('/:id', vpcController.getVpc);
router.delete('/:id', vpcController.deleteVpc);
router.post('/:id/subnets', vpcController.createSubnet);
router.delete('/:id/subnets/:subnetId', vpcController.deleteSubnet);
router.post('/:id/internet-gateway', vpcController.createInternetGateway);
router.post('/:id/route-tables', vpcController.createRouteTable);
router.post('/:id/route-tables/:rtId/associate', vpcController.associateRouteTable);
router.get('/:id/topology', vpcController.getTopology);

router.get('/security-groups', vpcController.listSecurityGroups);
router.post('/security-groups', vpcController.createSecurityGroup);
router.put('/security-groups/:sgId/rules', vpcController.updateSecurityGroupRules);
router.post('/security-groups/:sgId/check', vpcController.checkConnectivity);

export default router;
