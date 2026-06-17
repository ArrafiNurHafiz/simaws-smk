import { Request, Response, NextFunction } from 'express';
import * as ec2Service from '../services/ec2.service.js';
import { AppError } from '../utils/errors.js';
import { AMI_MAP, INSTANCE_TYPES } from '../constants/ec2.constants.js';

export async function listInstances(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const instances = await ec2Service.listInstances(req.user!.userId);
    res.json({ success: true, data: { instances } });
  } catch (err) {
    next(err);
  }
}

export async function launchInstance(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const { name, ami, instanceType, securityGroupId, elasticIp } = req.body;
    if (!name || !ami || !instanceType) {
      throw new AppError('Nama, AMI, dan tipe instans harus diisi', 400);
    }
    const instance = await ec2Service.launchInstance(
      req.user!.userId,
      name,
      ami,
      instanceType,
      securityGroupId,
      elasticIp
    );
    res.status(201).json({ success: true, message: 'Instance berhasil diluncurkan', data: { instance } });
  } catch (err) {
    next(err);
  }
}

export async function getInstance(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const { id } = req.params;
    const instance = await ec2Service.getInstance(id, req.user!.userId);
    res.json({ success: true, data: { instance } });
  } catch (err) {
    next(err);
  }
}

export async function startInstance(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const { id } = req.params;
    await ec2Service.startInstance(id, req.user!.userId);
    res.json({ success: true, message: 'Instance berhasil dijalankan' });
  } catch (err) {
    next(err);
  }
}

export async function stopInstance(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const { id } = req.params;
    await ec2Service.stopInstance(id, req.user!.userId);
    res.json({ success: true, message: 'Instance berhasil dihentikan' });
  } catch (err) {
    next(err);
  }
}

export async function rebootInstance(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const { id } = req.params;
    await ec2Service.rebootInstance(id, req.user!.userId);
    res.json({ success: true, message: 'Instance berhasil di-reboot' });
  } catch (err) {
    next(err);
  }
}

export async function terminateInstance(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const { id } = req.params;
    await ec2Service.terminateInstance(id, req.user!.userId);
    res.json({ success: true, message: 'Instance berhasil dihentikan' });
  } catch (err) {
    next(err);
  }
}

export async function getInstanceStats(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const { id } = req.params;
    const stats = await ec2Service.getInstanceStats(id, req.user!.userId);
    res.json({ success: true, data: { stats } });
  } catch (err) {
    next(err);
  }
}

export async function getConsoleOutput(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const { id } = req.params;
    const output = await ec2Service.getConsoleOutput(id, req.user!.userId);
    res.json({ success: true, data: { output } });
  } catch (err) {
    next(err);
  }
}

export async function assignElasticIp(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const { id } = req.params;
    const result = await ec2Service.assignElasticIp(id, req.user!.userId);
    res.json({ success: true, message: 'Elastic IP berhasil ditetapkan', data: result });
  } catch (err) {
    next(err);
  }
}

export async function listSecurityGroups(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const securityGroups = await ec2Service.listSecurityGroups(req.user!.userId);
    res.json({ success: true, data: { securityGroups } });
  } catch (err) {
    next(err);
  }
}

export async function createSecurityGroup(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const { name, rules } = req.body;
    if (!name || !rules || !Array.isArray(rules)) {
      throw new AppError('Nama dan aturan security group harus diisi', 400);
    }
    const sg = await ec2Service.createSecurityGroup(req.user!.userId, name, rules);
    res.status(201).json({ success: true, message: 'Security group berhasil dibuat', data: { securityGroup: sg } });
  } catch (err) {
    next(err);
  }
}

export async function listAmis(_req: Request, res: Response, _next: NextFunction): Promise<void> {
  const amis = Object.entries(AMI_MAP).map(([id, config]) => ({
    id,
    name: id,
    image: config.image,
    user: config.user,
  }));
  res.json({ success: true, data: { amis } });
}

export async function listInstanceTypes(_req: Request, res: Response, _next: NextFunction): Promise<void> {
  const types = Object.entries(INSTANCE_TYPES).map(([id, config]) => ({
    id,
    name: id,
    cpu: config.cpu,
    memory: config.memory,
  }));
  res.json({ success: true, data: { instanceTypes: types } });
}
