import * as Minio from 'minio';
import { prisma } from '../lib/prisma.js';
import { config } from '../config.js';
import { AppError, NotFoundError } from '../utils/errors.js';
import { logger } from '../utils/logger.js';
import type { Readable } from 'stream';

function createMinioClient(): Minio.Client {
  const endpoint = config.minio.endpoint;
  const colonIdx = endpoint.lastIndexOf(':');
  const host = colonIdx > 0 ? endpoint.substring(0, colonIdx) : endpoint;
  const port = colonIdx > 0 ? parseInt(endpoint.substring(colonIdx + 1), 10) : 9000;

  return new Minio.Client({
    endPoint: host,
    port,
    useSSL: config.minio.useSSL,
    accessKey: config.minio.accessKey,
    secretKey: config.minio.secretKey,
    region: config.localstack.region,
    pathStyle: true,
  });
}

const minioClient = createMinioClient();

function userPrefix(userId: string): string {
  return `user-${userId}-`;
}

function verifyBucketOwnership(bucketName: string, userId: string): void {
  if (!bucketName.startsWith(userPrefix(userId))) {
    throw new AppError('Akses ditolak: bucket bukan milik Anda', 403);
  }
}

interface BucketInfo {
  name: string;
  created: Date;
  size: number;
  objectCount: number;
}

interface ObjectInfo {
  name: string;
  size: number;
  lastModified: Date;
  etag: string;
  isDirectory: boolean;
}

interface StorageUsage {
  used: number;
  total: number;
}

export async function listBuckets(userId: string): Promise<BucketInfo[]> {
  const prefix = userPrefix(userId);
  const buckets = await minioClient.listBuckets();
  const userBuckets = buckets.filter((b) => b.name.startsWith(prefix));

  const result: BucketInfo[] = [];
  for (const bucket of userBuckets) {
    let size = 0;
    let count = 0;
    const stream = minioClient.listObjects(bucket.name, '', true);
    await new Promise<void>((resolve, reject) => {
      stream.on('data', (obj: Minio.BucketItem) => {
        if ('name' in obj && obj.name && !obj.name.endsWith('/')) {
          size += obj.size || 0;
          count++;
        }
      });
      stream.on('end', () => resolve());
      stream.on('error', (err) => reject(err));
    });

    result.push({
      name: bucket.name,
      created: bucket.creationDate,
      size,
      objectCount: count,
    });
  }

  return result;
}

export async function createBucket(bucketName: string, userId: string): Promise<{ name: string; created: Date }> {
  if (!/^[a-z0-9][a-z0-9.-]*$/.test(bucketName)) {
    throw new AppError('Nama bucket hanya boleh mengandung huruf kecil, angka, titik, dan strip', 400);
  }

  const fullName = `${userPrefix(userId)}${bucketName}`;

  try {
    await minioClient.makeBucket(fullName, config.localstack.region);
  } catch (err: any) {
    if (err.code === 'BucketAlreadyOwnedByYou' || err.code === 'BucketAlreadyExists') {
      throw new AppError('Bucket sudah ada', 409);
    }
    throw new AppError(`Gagal membuat bucket: ${err.message || 'Unknown error'}`, 500);
  }

  const resource = await prisma.awsResource.create({
    data: {
      type: 's3-bucket',
      name: fullName,
      config: { bucketName: fullName },
      status: 'RUNNING',
      userId,
    },
  });

  logger.info(`Bucket created: ${fullName} by user ${userId}`);
  return { name: fullName, created: new Date() };
}

export async function deleteBucket(bucketName: string, userId: string): Promise<void> {
  verifyBucketOwnership(bucketName, userId);

  const stream = minioClient.listObjects(bucketName, '', true);
  const objectsToDelete: string[] = [];
  await new Promise<void>((resolve, reject) => {
    stream.on('data', (obj: Minio.BucketItem) => {
      if ('name' in obj && obj.name) {
        objectsToDelete.push(obj.name);
      } else if ('prefix' in obj && obj.prefix) {
        objectsToDelete.push(obj.prefix);
      }
    });
    stream.on('end', () => resolve());
    stream.on('error', (err) => reject(err));
  });

  for (const objName of objectsToDelete) {
    await minioClient.removeObject(bucketName, objName);
  }

  await minioClient.removeBucket(bucketName);
  await prisma.awsResource.deleteMany({
    where: { name: bucketName, userId, type: 's3-bucket' },
  });

  logger.info(`Bucket deleted: ${bucketName} by user ${userId}`);
}

export async function listObjects(
  bucketName: string,
  prefix: string = '',
  recursive: boolean = true
): Promise<ObjectInfo[]> {
  const stream = minioClient.listObjects(bucketName, prefix, recursive);
  const objects: ObjectInfo[] = [];

  return new Promise((resolve, reject) => {
    stream.on('data', (obj: Minio.BucketItem) => {
      if ('name' in obj && obj.name) {
        objects.push({
          name: obj.name,
          size: obj.size || 0,
          lastModified: obj.lastModified || new Date(),
          etag: obj.etag || '',
          isDirectory: obj.name.endsWith('/'),
        });
      } else if ('prefix' in obj && obj.prefix) {
        objects.push({
          name: obj.prefix,
          size: 0,
          lastModified: new Date(),
          etag: '',
          isDirectory: true,
        });
      }
    });
    stream.on('end', () => resolve(objects));
    stream.on('error', (err) => reject(new AppError(`Gagal mengambil daftar objek: ${err.message}`, 500)));
  });
}

export async function uploadObject(
  bucketName: string,
  objectName: string,
  fileBuffer: Buffer,
  contentType: string,
  userId: string
): Promise<{ etag: string; versionId: string }> {
  verifyBucketOwnership(bucketName, userId);

  const metaData: Record<string, string> = {
    'Content-Type': contentType,
  };

  try {
    const result = await minioClient.putObject(bucketName, objectName, fileBuffer, fileBuffer.length, metaData);
    logger.info(`Object uploaded: ${bucketName}/${objectName} by user ${userId}`);
    return { etag: result.etag || '', versionId: result.versionId || '' };
  } catch (err: any) {
    throw new AppError(`Gagal mengunggah objek: ${err.message || 'Unknown error'}`, 500);
  }
}

export async function getObject(bucketName: string, objectName: string): Promise<{ stream: Readable; stat: Minio.BucketItemStat }> {
  try {
    const stream = await (minioClient.getObject(bucketName, objectName) as Promise<Readable>);
    const stat = await minioClient.statObject(bucketName, objectName);
    return { stream, stat };
  } catch (err: any) {
    if (err.code === 'NotFound') {
      throw new NotFoundError('Objek tidak ditemukan');
    }
    throw new AppError(`Gagal mengambil objek: ${err.message || 'Unknown error'}`, 500);
  }
}

export async function deleteObject(bucketName: string, objectName: string, userId: string): Promise<void> {
  verifyBucketOwnership(bucketName, userId);

  try {
    await minioClient.removeObject(bucketName, objectName);
    logger.info(`Object deleted: ${bucketName}/${objectName} by user ${userId}`);
  } catch (err: any) {
    if (err.code === 'NotFound') {
      throw new NotFoundError('Objek tidak ditemukan');
    }
    throw new AppError(`Gagal menghapus objek: ${err.message || 'Unknown error'}`, 500);
  }
}

export async function renameObject(
  bucketName: string,
  sourceObject: string,
  targetObject: string,
  userId: string
): Promise<void> {
  verifyBucketOwnership(bucketName, userId);

  try {
    const source = `/${bucketName}/${sourceObject}`;
    const conditions = new Minio.CopyConditions();
    await minioClient.copyObject(bucketName, targetObject, source, conditions);
    await minioClient.removeObject(bucketName, sourceObject);
    logger.info(`Object renamed: ${bucketName}/${sourceObject} -> ${targetObject} by user ${userId}`);
  } catch (err: any) {
    if (err.code === 'NotFound') {
      throw new NotFoundError('Objek sumber tidak ditemukan');
    }
    throw new AppError(`Gagal mengganti nama objek: ${err.message || 'Unknown error'}`, 500);
  }
}

export async function getPresignedGetUrl(
  bucketName: string,
  objectName: string,
  expiry: number = 3600
): Promise<string> {
  try {
    return await minioClient.presignedGetObject(bucketName, objectName, expiry);
  } catch (err: any) {
    throw new AppError(`Gagal membuat presigned URL: ${err.message || 'Unknown error'}`, 500);
  }
}

export async function getPresignedPutUrl(
  bucketName: string,
  objectName: string,
  expiry: number = 3600
): Promise<string> {
  try {
    return await minioClient.presignedPutObject(bucketName, objectName, expiry);
  } catch (err: any) {
    throw new AppError(`Gagal membuat presigned URL: ${err.message || 'Unknown error'}`, 500);
  }
}

function buildBucketPolicyJson(bucketName: string, policy: 'public' | 'private' | 'authenticated'): string {
  const resource = `arn:aws:s3:::${bucketName}/*`;
  const bucketResource = `arn:aws:s3:::${bucketName}`;

  switch (policy) {
    case 'public':
      return JSON.stringify({
        Version: '2012-10-17',
        Statement: [
          {
            Effect: 'Allow',
            Principal: { AWS: ['*'] },
            Action: ['s3:GetObject'],
            Resource: [resource],
          },
        ],
      });
    case 'authenticated':
      return JSON.stringify({
        Version: '2012-10-17',
        Statement: [
          {
            Effect: 'Allow',
            Principal: { AWS: ['*'] },
            Action: ['s3:GetObject'],
            Resource: [resource],
          },
        ],
      });
    case 'private':
    default:
      return JSON.stringify({
        Version: '2012-10-17',
        Statement: [],
      });
  }
}

export async function setBucketPolicy(bucketName: string, policy: 'public' | 'private' | 'authenticated'): Promise<void> {
  try {
    const policyStr = buildBucketPolicyJson(bucketName, policy);
    await minioClient.setBucketPolicy(bucketName, policyStr);
    logger.info(`Bucket policy set: ${bucketName} -> ${policy}`);
  } catch (err: any) {
    throw new AppError(`Gagal mengatur policy bucket: ${err.message || 'Unknown error'}`, 500);
  }
}

export async function getBucketPolicy(bucketName: string): Promise<string> {
  try {
    return await minioClient.getBucketPolicy(bucketName);
  } catch (err: any) {
    if (err.code === 'NoSuchBucketPolicy') {
      return JSON.stringify({ Version: '2012-10-17', Statement: [] });
    }
    throw new AppError(`Gagal mengambil policy bucket: ${err.message || 'Unknown error'}`, 500);
  }
}

export async function getStorageUsage(userId: string): Promise<StorageUsage> {
  const prefix = userPrefix(userId);
  const buckets = await minioClient.listBuckets();
  const userBuckets = buckets.filter((b) => b.name.startsWith(prefix));

  let used = 0;
  for (const bucket of userBuckets) {
    const stream = minioClient.listObjects(bucket.name, '', true);
    await new Promise<void>((resolve, reject) => {
      stream.on('data', (obj: Minio.BucketItem) => {
        if ('name' in obj && obj.name && !obj.name.endsWith('/')) {
          used += obj.size || 0;
        }
      });
      stream.on('end', () => resolve());
      stream.on('error', (err) => reject(err));
    });
  }

  const total = 5 * 1024 * 1024 * 1024;
  return { used, total };
}

export async function searchObjects(bucketName: string, query: string): Promise<ObjectInfo[]> {
  const allObjects = await listObjects(bucketName, '', true);
  return allObjects.filter((obj) => obj.name.toLowerCase().includes(query.toLowerCase()));
}
