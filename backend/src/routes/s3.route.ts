import { Router } from 'express';
import * as s3Controller from '../controllers/s3.controller.js';
import { authenticate } from '../middleware/auth.middleware.js';

const router = Router();

router.use(authenticate);

router.get('/', s3Controller.listBuckets);
router.post('/', s3Controller.createBucket);
router.delete('/:bucket', s3Controller.deleteBucket);

router.get('/storage/usage', s3Controller.getStorageUsage);

router.get('/:bucket/objects', s3Controller.listObjects);
router.get('/:bucket/objects/search', s3Controller.searchObjectsHandler);
router.post('/:bucket/upload', s3Controller.uploadMiddleware, s3Controller.uploadObject);
router.get('/:bucket/download/:object(*)', s3Controller.downloadObject);
router.patch('/:bucket/rename/:object(*)', s3Controller.renameObject);
router.delete('/:bucket/:object(*)', s3Controller.deleteObject);

router.post('/:bucket/presigned-get', s3Controller.getPresignedGetUrl);
router.post('/:bucket/presigned-put', s3Controller.getPresignedPutUrl);

router.put('/:bucket/policy', s3Controller.setBucketPolicy);
router.get('/:bucket/policy', s3Controller.getBucketPolicy);

export default router;
