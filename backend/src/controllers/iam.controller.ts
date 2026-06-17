import { Request, Response, NextFunction } from 'express';
import { z } from 'zod';
import * as iamService from '../services/iam.service.js';

const createUserSchema = z.object({
  name: z.string().min(1, 'Nama user harus diisi').max(128),
});

const createGroupSchema = z.object({
  name: z.string().min(1, 'Nama group harus diisi').max(128),
});

const addUserToGroupSchema = z.object({
  userId: z.string().uuid(),
});

const createPolicySchema = z.object({
  name: z.string().min(1, 'Nama policy harus diisi').max(128),
  document: z.object({
    Version: z.string(),
    Statement: z.array(
      z.object({
        Effect: z.enum(['Allow', 'Deny']),
        Action: z.array(z.string()),
        Resource: z.array(z.string()),
        Condition: z.any().optional(),
      })
    ),
  }),
});

const attachPolicySchema = z.object({
  targetType: z.enum(['user', 'group', 'role']),
  targetId: z.string().uuid(),
  policyId: z.string().uuid(),
});

const detachPolicySchema = z.object({
  targetType: z.enum(['user', 'group', 'role']),
  targetId: z.string().uuid(),
  policyId: z.string().uuid(),
});

const simulateSchema = z.object({
  policyId: z.string().uuid(),
  action: z.string().min(1),
  resource: z.string().min(1),
});

const updateAccessKeySchema = z.object({
  status: z.enum(['Active', 'Inactive']),
});

export async function createUser(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const parsed = createUserSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ success: false, errors: parsed.error.flatten().fieldErrors });
      return;
    }
    const user = await iamService.createUser(req.user!.userId, parsed.data.name);
    res.status(201).json({ success: true, data: user });
  } catch (error) {
    next(error);
  }
}

export async function listUsers(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const users = await iamService.listUsers(req.user!.userId);
    res.json({ success: true, data: users });
  } catch (error) {
    next(error);
  }
}

export async function deleteUser(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    await iamService.deleteUser(req.user!.userId, req.params.id);
    res.json({ success: true, message: 'IAM user berhasil dihapus' });
  } catch (error) {
    next(error);
  }
}

export async function createGroup(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const parsed = createGroupSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ success: false, errors: parsed.error.flatten().fieldErrors });
      return;
    }
    const group = await iamService.createGroup(req.user!.userId, parsed.data.name);
    res.status(201).json({ success: true, data: group });
  } catch (error) {
    next(error);
  }
}

export async function listGroups(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const groups = await iamService.listGroups(req.user!.userId);
    res.json({ success: true, data: groups });
  } catch (error) {
    next(error);
  }
}

export async function addUserToGroup(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const parsed = addUserToGroupSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ success: false, errors: parsed.error.flatten().fieldErrors });
      return;
    }
    await iamService.addUserToGroup(req.user!.userId, req.params.id, parsed.data.userId);
    res.json({ success: true, message: 'User berhasil ditambahkan ke group' });
  } catch (error) {
    next(error);
  }
}

export async function removeUserFromGroup(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    await iamService.removeUserFromGroup(req.user!.userId, req.params.id, req.params.userId);
    res.json({ success: true, message: 'User berhasil dihapus dari group' });
  } catch (error) {
    next(error);
  }
}

export async function listGroupUsers(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const users = await iamService.listGroupUsers(req.params.id);
    res.json({ success: true, data: users });
  } catch (error) {
    next(error);
  }
}

export async function createPolicy(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const parsed = createPolicySchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ success: false, errors: parsed.error.flatten().fieldErrors });
      return;
    }
    const policy = await iamService.createPolicy(req.user!.userId, parsed.data.name, parsed.data.document);
    res.status(201).json({ success: true, data: policy });
  } catch (error) {
    next(error);
  }
}

export async function listPolicies(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const policies = await iamService.listPolicies(req.user!.userId);
    res.json({ success: true, data: policies });
  } catch (error) {
    next(error);
  }
}

export async function attachPolicy(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const parsed = attachPolicySchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ success: false, errors: parsed.error.flatten().fieldErrors });
      return;
    }
    await iamService.attachPolicy(req.user!.userId, parsed.data.targetType, parsed.data.targetId, parsed.data.policyId);
    res.json({ success: true, message: 'Policy berhasil di-attach' });
  } catch (error) {
    next(error);
  }
}

export async function detachPolicy(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const parsed = detachPolicySchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ success: false, errors: parsed.error.flatten().fieldErrors });
      return;
    }
    await iamService.detachPolicy(req.user!.userId, parsed.data.targetType, parsed.data.targetId, parsed.data.policyId);
    res.json({ success: true, message: 'Policy berhasil di-detach' });
  } catch (error) {
    next(error);
  }
}

export async function simulatePolicy(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const parsed = simulateSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ success: false, errors: parsed.error.flatten().fieldErrors });
      return;
    }
    const result = await iamService.simulatePolicy(parsed.data.policyId, parsed.data.action, parsed.data.resource);
    res.json({ success: true, data: result });
  } catch (error) {
    next(error);
  }
}

export async function createAccessKey(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const result = await iamService.createAccessKey(req.user!.userId, req.params.iamUserId);
    res.status(201).json({ success: true, data: result });
  } catch (error) {
    next(error);
  }
}

export async function listAccessKeys(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const keys = await iamService.listAccessKeys(req.user!.userId, req.params.iamUserId);
    res.json({ success: true, data: keys });
  } catch (error) {
    next(error);
  }
}

export async function updateAccessKey(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const parsed = updateAccessKeySchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ success: false, errors: parsed.error.flatten().fieldErrors });
      return;
    }
    await iamService.updateAccessKey(req.user!.userId, req.params.iamUserId, req.params.keyId, parsed.data.status);
    res.json({ success: true, message: 'Status access key berhasil diupdate' });
  } catch (error) {
    next(error);
  }
}

export async function deleteAccessKey(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    await iamService.deleteAccessKey(req.user!.userId, req.params.iamUserId, req.params.keyId);
    res.json({ success: true, message: 'Access key berhasil dihapus' });
  } catch (error) {
    next(error);
  }
}
