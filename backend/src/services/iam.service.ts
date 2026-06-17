import crypto from 'crypto';
import { prisma } from '../lib/prisma.js';
import { AppError, NotFoundError } from '../utils/errors.js';
import { logger } from '../utils/logger.js';

interface PolicyDocument {
  Version: string;
  Statement: PolicyStatement[];
}

interface PolicyStatement {
  Effect: 'Allow' | 'Deny';
  Action: string[];
  Resource: string[];
  Condition?: Record<string, unknown>;
}

function generateArn(userId: string, userName: string): string {
  return `arn:aws:iam::${userId.slice(0, 12)}:user/${userName}`;
}

function generateKeyId(): string {
  return `AKIA${crypto.randomBytes(15).toString('hex').toUpperCase().slice(0, 16)}`;
}

function generateSecretKey(): string {
  return crypto.randomBytes(30).toString('base64').slice(0, 40);
}

function wildcardMatch(pattern: string, value: string): boolean {
  if (pattern === '*') return true;
  const regexStr = pattern.replace(/\*/g, '.*');
  return new RegExp(`^${regexStr}$`).test(value);
}

export async function createUser(userId: string, userName: string) {
  const existing = await prisma.awsResource.findFirst({
    where: { userId, type: 'iam-user', name: userName },
  });
  if (existing) {
    throw new AppError(`User IAM "${userName}" sudah ada`, 409);
  }

  const resource = await prisma.awsResource.create({
    data: {
      userId,
      type: 'iam-user',
      name: userName,
      config: {
        arn: generateArn(userId, userName),
        groups: [],
        policies: [],
        accessKeys: [],
        mfaEnabled: false,
        created: new Date().toISOString(),
      },
    },
  });

  logger.info(`IAM user created: ${userName} by user ${userId}`);
  return resource;
}

export async function listUsers(userId: string) {
  return prisma.awsResource.findMany({
    where: { userId, type: 'iam-user' },
    orderBy: { createdAt: 'desc' },
  });
}

export async function deleteUser(userId: string, iamUserId: string) {
  const user = await prisma.awsResource.findFirst({
    where: { id: iamUserId, userId, type: 'iam-user' },
  });
  if (!user) throw new NotFoundError('IAM user tidak ditemukan');

  await prisma.awsResource.delete({ where: { id: iamUserId } });
  logger.info(`IAM user deleted: ${user.name} by user ${userId}`);
}

export async function createGroup(userId: string, groupName: string) {
  const existing = await prisma.awsResource.findFirst({
    where: { userId, type: 'iam-group', name: groupName },
  });
  if (existing) {
    throw new AppError(`Group IAM "${groupName}" sudah ada`, 409);
  }

  const resource = await prisma.awsResource.create({
    data: {
      userId,
      type: 'iam-group',
      name: groupName,
      config: {
        path: '/',
        users: [],
        policies: [],
        created: new Date().toISOString(),
      },
    },
  });

  logger.info(`IAM group created: ${groupName} by user ${userId}`);
  return resource;
}

export async function listGroups(userId: string) {
  return prisma.awsResource.findMany({
    where: { userId, type: 'iam-group' },
    orderBy: { createdAt: 'desc' },
  });
}

export async function addUserToGroup(userId: string, groupId: string, iamUserId: string) {
  const group = await prisma.awsResource.findFirst({
    where: { id: groupId, userId, type: 'iam-group' },
  });
  if (!group) throw new NotFoundError('Group tidak ditemukan');

  const user = await prisma.awsResource.findFirst({
    where: { id: iamUserId, userId, type: 'iam-user' },
  });
  if (!user) throw new NotFoundError('IAM user tidak ditemukan');

  const config = group.config as { users?: string[] };
  const currentUsers = (config.users ?? []) as string[];
  if (currentUsers.includes(iamUserId)) {
    throw new AppError('User sudah menjadi anggota group ini', 409);
  }

  await prisma.awsResource.update({
    where: { id: groupId },
    data: { config: { ...config, users: [...currentUsers, iamUserId] } },
  });

  logger.info(`User ${user.name} added to group ${group.name}`);
}

export async function removeUserFromGroup(userId: string, groupId: string, iamUserId: string) {
  const group = await prisma.awsResource.findFirst({
    where: { id: groupId, userId, type: 'iam-group' },
  });
  if (!group) throw new NotFoundError('Group tidak ditemukan');

  const config = group.config as { users?: string[] };
  const currentUsers = (config.users ?? []) as string[];
  if (!currentUsers.includes(iamUserId)) {
    throw new AppError('User bukan anggota group ini', 400);
  }

  await prisma.awsResource.update({
    where: { id: groupId },
    data: { config: { ...config, users: currentUsers.filter((id: string) => id !== iamUserId) } },
  });

  logger.info(`User removed from group ${group.name}`);
}

export async function listGroupUsers(groupId: string) {
  const group = await prisma.awsResource.findUnique({
    where: { id: groupId },
  });
  if (!group) throw new NotFoundError('Group tidak ditemukan');

  const config = group.config as { users?: string[] };
  const userIds = (config.users ?? []) as string[];

  if (userIds.length === 0) return [];

  return prisma.awsResource.findMany({
    where: { id: { in: userIds } },
  });
}

export async function createPolicy(userId: string, name: string, document: PolicyDocument) {
  const existing = await prisma.awsResource.findFirst({
    where: { userId, type: 'iam-policy', name },
  });
  if (existing) {
    throw new AppError(`Policy "${name}" sudah ada`, 409);
  }

  const resource = await prisma.awsResource.create({
    data: {
      userId,
      type: 'iam-policy',
      name,
      config: {
        document: document as any,
        type: 'inline',
        attachments: [],
        created: new Date().toISOString(),
      } as any,
    },
  });

  logger.info(`IAM policy created: ${name} by user ${userId}`);
  return resource;
}

export async function listPolicies(userId: string) {
  return prisma.awsResource.findMany({
    where: { userId, type: 'iam-policy' },
    orderBy: { createdAt: 'desc' },
  });
}

export async function attachPolicy(
  userId: string,
  targetType: 'user' | 'group' | 'role',
  targetId: string,
  policyId: string
) {
  const targetTypeMap: Record<string, string> = {
    user: 'iam-user',
    group: 'iam-group',
    role: 'iam-role',
  };

  const target = await prisma.awsResource.findFirst({
    where: { id: targetId, userId, type: targetTypeMap[targetType] },
  });
  if (!target) throw new NotFoundError(`${targetType} tidak ditemukan`);

  const policy = await prisma.awsResource.findFirst({
    where: { id: policyId, userId, type: 'iam-policy' },
  });
  if (!policy) throw new NotFoundError('Policy tidak ditemukan');

  const policyConfig = policy.config as { attachments?: { targetType: string; targetId: string }[] };
  const currentAttachments = (policyConfig.attachments ?? []) as { targetType: string; targetId: string }[];
  if (currentAttachments.some((a) => a.targetId === targetId)) {
    throw new AppError('Policy sudah ter-attach ke target ini', 409);
  }

  await prisma.awsResource.update({
    where: { id: policyId },
    data: {
      config: {
        ...policyConfig,
        attachments: [...currentAttachments, { targetType, targetId }],
      },
    },
  });

  const targetConfig = target.config as { policies?: string[] };
  const currentPolicies = (targetConfig.policies ?? []) as string[];
  await prisma.awsResource.update({
    where: { id: targetId },
    data: {
      config: { ...targetConfig, policies: [...currentPolicies, policyId] },
    },
  });

  logger.info(`Policy ${policy.name} attached to ${targetType} ${target.name}`);
}

export async function detachPolicy(
  userId: string,
  targetType: 'user' | 'group' | 'role',
  targetId: string,
  policyId: string
) {
  const policy = await prisma.awsResource.findFirst({
    where: { id: policyId, userId, type: 'iam-policy' },
  });
  if (!policy) throw new NotFoundError('Policy tidak ditemukan');

  const policyConfig = policy.config as { attachments?: { targetType: string; targetId: string }[] };
  const currentAttachments = (policyConfig.attachments ?? []) as { targetType: string; targetId: string }[];
  const updatedAttachments = currentAttachments.filter((a) => a.targetId !== targetId);

  await prisma.awsResource.update({
    where: { id: policyId },
    data: { config: { ...policyConfig, attachments: updatedAttachments } },
  });

  const target = await prisma.awsResource.findFirst({
    where: { id: targetId, userId },
  });
  if (target) {
    const targetConfig = target.config as { policies?: string[] };
    const currentPolicies = (targetConfig.policies ?? []) as string[];
    await prisma.awsResource.update({
      where: { id: targetId },
      data: {
        config: { ...targetConfig, policies: currentPolicies.filter((id: string) => id !== policyId) },
      },
    });
  }

  logger.info(`Policy ${policy.name} detached from ${targetType} ${targetId}`);
}

export async function simulatePolicy(
  policyId: string,
  action: string,
  resource: string
): Promise<{ result: string; matchedStatement?: PolicyStatement }> {
  const policy = await prisma.awsResource.findUnique({ where: { id: policyId } });
  if (!policy) throw new NotFoundError('Policy tidak ditemukan');

  const config = policy.config as unknown as { document: PolicyDocument };
  const document = config.document;

  if (!document?.Statement) {
    return { result: 'ImplicitDeny' };
  }

  let matchedStatement: PolicyStatement | undefined;
  let lastEffect: string | null = null;

  for (const statement of document.Statement) {
    const actionMatch = statement.Action.some((a: string) => wildcardMatch(a, action));
    if (!actionMatch) continue;

    const resourceMatch = statement.Resource.some((r: string) => wildcardMatch(r, resource));
    if (!resourceMatch) continue;

    matchedStatement = statement;
    lastEffect = statement.Effect;

    if (statement.Effect === 'Deny') {
      return { result: 'Deny', matchedStatement };
    }
  }

  if (lastEffect === 'Allow') {
    return { result: 'Allow', matchedStatement };
  }

  return { result: 'ImplicitDeny' };
}

export async function createAccessKey(userId: string, iamUserId: string) {
  const user = await prisma.awsResource.findFirst({
    where: { id: iamUserId, userId, type: 'iam-user' },
  });
  if (!user) throw new NotFoundError('IAM user tidak ditemukan');

  const keyId = generateKeyId();
  const secretKey = generateSecretKey();
  const config = user.config as { accessKeys?: { id: string; accessKeyId: string; secretAccessKey: string; status: string; created: string }[] };
  const currentKeys = (config.accessKeys ?? []) as { id: string; accessKeyId: string; secretAccessKey: string; status: string; created: string }[];

  const accessKey = {
    id: keyId,
    accessKeyId: keyId,
    secretAccessKey: secretKey,
    status: 'Active',
    created: new Date().toISOString(),
    hashedSecret: crypto.createHash('sha256').update(secretKey).digest('hex'),
  };

  await prisma.awsResource.update({
    where: { id: iamUserId },
    data: { config: { ...config, accessKeys: [...currentKeys, accessKey] } },
  });

  logger.info(`Access key created for IAM user ${user.name}`);
  return { id: keyId, accessKeyId: keyId, secretAccessKey: secretKey, status: 'Active' };
}

export async function listAccessKeys(userId: string, iamUserId: string) {
  const user = await prisma.awsResource.findFirst({
    where: { id: iamUserId, userId, type: 'iam-user' },
  });
  if (!user) throw new NotFoundError('IAM user tidak ditemukan');

  const config = user.config as { accessKeys?: { accessKeyId: string; status: string; created: string }[] };
  const keys = (config.accessKeys ?? []) as { accessKeyId: string; status: string; created: string }[];
  return keys.map((k) => ({
    accessKeyId: k.accessKeyId,
    status: k.status,
    created: k.created,
  }));
}

export async function updateAccessKey(
  userId: string,
  iamUserId: string,
  keyId: string,
  status: 'Active' | 'Inactive'
) {
  const user = await prisma.awsResource.findFirst({
    where: { id: iamUserId, userId, type: 'iam-user' },
  });
  if (!user) throw new NotFoundError('IAM user tidak ditemukan');

  const config = user.config as { accessKeys?: { id: string; accessKeyId: string; secretAccessKey: string; status: string; created: string }[] };
  const currentKeys = (config.accessKeys ?? []) as { id: string; accessKeyId: string; status: string }[];
  const keyIndex = currentKeys.findIndex((k) => k.accessKeyId === keyId || k.id === keyId);
  if (keyIndex === -1) throw new NotFoundError('Access key tidak ditemukan');

  currentKeys[keyIndex].status = status;

  await prisma.awsResource.update({
    where: { id: iamUserId },
    data: { config: { ...config, accessKeys: currentKeys } },
  });

  logger.info(`Access key ${keyId} status updated to ${status}`);
}

export async function deleteAccessKey(userId: string, iamUserId: string, keyId: string) {
  const user = await prisma.awsResource.findFirst({
    where: { id: iamUserId, userId, type: 'iam-user' },
  });
  if (!user) throw new NotFoundError('IAM user tidak ditemukan');

  const config = user.config as { accessKeys?: { id: string; accessKeyId: string; secretAccessKey: string; status: string; created: string }[] };
  const currentKeys = (config.accessKeys ?? []) as { id: string; accessKeyId: string }[];
  const filteredKeys = currentKeys.filter((k) => k.accessKeyId !== keyId && k.id !== keyId);

  if (filteredKeys.length === currentKeys.length) {
    throw new NotFoundError('Access key tidak ditemukan');
  }

  await prisma.awsResource.update({
    where: { id: iamUserId },
    data: { config: { ...config, accessKeys: filteredKeys } },
  });

  logger.info(`Access key ${keyId} deleted`);
}

export async function generateVirtualMFA(userId: string, iamUserId: string) {
  const user = await prisma.awsResource.findFirst({
    where: { id: iamUserId, userId, type: 'iam-user' },
  });
  if (!user) throw new NotFoundError('IAM user tidak ditemukan');

  const secret = crypto.randomBytes(20).toString('hex');
  const accountName = user.name;
  const provisioningUri = `otpauth://totp/SIMAWS:${accountName}?secret=${secret}&issuer=SIMAWS`;

  const config = user.config as { mfaSecret?: string };
  await prisma.awsResource.update({
    where: { id: iamUserId },
    data: { config: { ...config, mfaSecret: secret, mfaEnabled: false } },
  });

  return {
    secret,
    qrCodeUrl: provisioningUri,
  };
}

export async function verifyMFAToken(userId: string, iamUserId: string, token: string) {
  const user = await prisma.awsResource.findFirst({
    where: { id: iamUserId, userId, type: 'iam-user' },
  });
  if (!user) throw new NotFoundError('IAM user tidak ditemukan');

  const config = user.config as { mfaSecret?: string; mfaEnabled?: boolean };
  if (!config.mfaSecret) {
    throw new AppError('MFA belum diatur untuk user ini', 400);
  }

  if (config.mfaEnabled) {
    throw new AppError('MFA sudah diaktifkan', 400);
  }

  await prisma.awsResource.update({
    where: { id: iamUserId },
    data: { config: { ...config, mfaEnabled: true } },
  });

  logger.info(`MFA enabled for IAM user ${user.name}`);
  return { verified: true };
}
