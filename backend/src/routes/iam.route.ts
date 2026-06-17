import { Router } from 'express';
import * as iamController from '../controllers/iam.controller.js';
import { authenticate } from '../middleware/auth.middleware.js';

const router = Router();

router.use(authenticate);

router.get('/users', iamController.listUsers);
router.post('/users', iamController.createUser);
router.delete('/users/:id', iamController.deleteUser);

router.get('/groups', iamController.listGroups);
router.post('/groups', iamController.createGroup);
router.post('/groups/:id/users', iamController.addUserToGroup);
router.delete('/groups/:id/users/:userId', iamController.removeUserFromGroup);
router.get('/groups/:id/users', iamController.listGroupUsers);

router.get('/policies', iamController.listPolicies);
router.post('/policies', iamController.createPolicy);
router.post('/policies/attach', iamController.attachPolicy);
router.post('/policies/detach', iamController.detachPolicy);
router.post('/simulate', iamController.simulatePolicy);

router.get('/access-keys/:iamUserId', iamController.listAccessKeys);
router.post('/access-keys/:iamUserId', iamController.createAccessKey);
router.patch('/access-keys/:iamUserId/:keyId', iamController.updateAccessKey);
router.delete('/access-keys/:iamUserId/:keyId', iamController.deleteAccessKey);

export default router;
