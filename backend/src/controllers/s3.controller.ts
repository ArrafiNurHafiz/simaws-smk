import { Request, Response, NextFunction } from 'express';
import multer from 'multer';
import * as s3Service from '../services/s3.service.js';
import { AppError } from '../utils/errors.js';

const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 100 * 1024 * 1024 },
});

export const uploadMiddleware = upload.single('file');

export async function listBuckets(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const buckets = await s3Service.listBuckets(req.user!.userId);
    res.json({ success: true, data: { buckets } });
  } catch (err) {
    next(err);
  }
}

export async function createBucket(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const { name } = req.body;
    if (!name || typeof name !== 'string') {
      throw new AppError('Nama bucket harus diisi', 400);
    }
    const bucket = await s3Service.createBucket(name, req.user!.userId);
    res.status(201).json({ success: true, message: 'Bucket berhasil dibuat', data: { bucket } });
  } catch (err) {
    next(err);
  }
}

export async function deleteBucket(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const { bucket } = req.params;
    await s3Service.deleteBucket(bucket, req.user!.userId);
    res.json({ success: true, message: 'Bucket berhasil dihapus' });
  } catch (err) {
    next(err);
  }
}

export async function listObjects(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const { bucket } = req.params;
    const prefix = (req.query.prefix as string) || '';
    const recursive = req.query.recursive !== 'false';
    const objects = await s3Service.listObjects(bucket, prefix, recursive);
    res.json({ success: true, data: { objects } });
  } catch (err) {
    next(err);
  }
}

export async function uploadObject(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const { bucket } = req.params;
    if (!req.file) {
      throw new AppError('File harus diunggah', 400);
    }
    const objectName = req.body.path
      ? `${req.body.path}/${req.file.originalname}`
      : req.file.originalname;
    const result = await s3Service.uploadObject(
      bucket,
      objectName,
      req.file.buffer,
      req.file.mimetype,
      req.user!.userId
    );
    res.status(201).json({ success: true, message: 'File berhasil diunggah', data: result });
  } catch (err) {
    next(err);
  }
}

export async function downloadObject(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const { bucket, object } = req.params;
    const { stream, stat } = await s3Service.getObject(bucket, object);
    const contentType = typeof stat.metaData?.['content-type'] === 'string' ? stat.metaData['content-type'] : 'application/octet-stream';
    res.setHeader('Content-Type', contentType);
    res.setHeader('Content-Length', stat.size.toString());
    res.setHeader('Content-Disposition', `attachment; filename="${object.split('/').pop()}"`);
    stream.pipe(res);
  } catch (err) {
    next(err);
  }
}

export async function renameObject(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const { bucket, object } = req.params;
    const { newName } = req.body;
    if (!newName || typeof newName !== 'string') {
      throw new AppError('Nama baru harus diisi', 400);
    }
    await s3Service.renameObject(bucket, object, newName, req.user!.userId);
    res.json({ success: true, message: 'Objek berhasil diganti nama' });
  } catch (err) {
    next(err);
  }
}

export async function deleteObject(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const { bucket, object } = req.params;
    await s3Service.deleteObject(bucket, object, req.user!.userId);
    res.json({ success: true, message: 'Objek berhasil dihapus' });
  } catch (err) {
    next(err);
  }
}

export async function getPresignedGetUrl(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const { bucket } = req.params;
    const { object, expiry } = req.body;
    if (!object || typeof object !== 'string') {
      throw new AppError('Nama objek harus diisi', 400);
    }
    const url = await s3Service.getPresignedGetUrl(bucket, object, expiry || 3600);
    res.json({ success: true, data: { url } });
  } catch (err) {
    next(err);
  }
}

export async function getPresignedPutUrl(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const { bucket } = req.params;
    const { object, expiry } = req.body;
    if (!object || typeof object !== 'string') {
      throw new AppError('Nama objek harus diisi', 400);
    }
    const url = await s3Service.getPresignedPutUrl(bucket, object, expiry || 3600);
    res.json({ success: true, data: { url } });
  } catch (err) {
    next(err);
  }
}

export async function setBucketPolicy(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const { bucket } = req.params;
    const { policy } = req.body;
    if (!['public', 'private', 'authenticated'].includes(policy)) {
      throw new AppError('Policy harus public, private, atau authenticated', 400);
    }
    await s3Service.setBucketPolicy(bucket, policy);
    res.json({ success: true, message: 'Policy bucket berhasil diatur' });
  } catch (err) {
    next(err);
  }
}

export async function getBucketPolicy(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const { bucket } = req.params;
    const policy = await s3Service.getBucketPolicy(bucket);
    res.json({ success: true, data: { policy: JSON.parse(policy) } });
  } catch (err) {
    next(err);
  }
}

export async function getStorageUsage(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const usage = await s3Service.getStorageUsage(req.user!.userId);
    res.json({ success: true, data: { usage } });
  } catch (err) {
    next(err);
  }
}

export async function searchObjectsHandler(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const { bucket } = req.params;
    const query = (req.query.q as string) || '';
    const objects = await s3Service.searchObjects(bucket, query);
    res.json({ success: true, data: { objects } });
  } catch (err) {
    next(err);
  }
}
