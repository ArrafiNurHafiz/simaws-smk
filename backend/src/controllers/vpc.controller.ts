import { Request, Response, NextFunction } from 'express';
import * as vpcService from '../services/vpc.service.js';
import { AppError } from '../utils/errors.js';

export async function listVpcs(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const vpcs = await vpcService.listVpcs(req.user!.userId);
    res.json({ success: true, data: { vpcs } });
  } catch (err) {
    next(err);
  }
}

export async function createVpc(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const { name, cidrBlock } = req.body;
    if (!name || !cidrBlock) {
      throw new AppError('Nama dan CIDR block harus diisi', 400);
    }
    const vpc = await vpcService.createVpc(req.user!.userId, name, cidrBlock);
    res.status(201).json({ success: true, message: 'VPC berhasil dibuat', data: { vpc } });
  } catch (err) {
    next(err);
  }
}

export async function getVpc(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const { id } = req.params;
    const vpc = await vpcService.getVpc(req.user!.userId, id);
    res.json({ success: true, data: { vpc } });
  } catch (err) {
    next(err);
  }
}

export async function deleteVpc(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const { id } = req.params;
    await vpcService.deleteVpc(req.user!.userId, id);
    res.json({ success: true, message: 'VPC berhasil dihapus' });
  } catch (err) {
    next(err);
  }
}

export async function createSubnet(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const { id } = req.params;
    const { name, cidr, isPublic } = req.body;
    if (!name || !cidr) {
      throw new AppError('Nama dan CIDR subnet harus diisi', 400);
    }
    const subnet = await vpcService.createSubnet(req.user!.userId, id, name, cidr, isPublic ?? false);
    res.status(201).json({ success: true, message: 'Subnet berhasil dibuat', data: { subnet } });
  } catch (err) {
    next(err);
  }
}

export async function deleteSubnet(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const { id, subnetId } = req.params;
    await vpcService.deleteSubnet(req.user!.userId, id, subnetId);
    res.json({ success: true, message: 'Subnet berhasil dihapus' });
  } catch (err) {
    next(err);
  }
}

export async function createInternetGateway(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const { id } = req.params;
    await vpcService.createInternetGateway(req.user!.userId, id);
    res.status(201).json({ success: true, message: 'Internet Gateway berhasil dibuat dan dipasang' });
  } catch (err) {
    next(err);
  }
}

export async function createRouteTable(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const { id } = req.params;
    const { name, routes } = req.body;
    if (!name) {
      throw new AppError('Nama route table harus diisi', 400);
    }
    const rt = await vpcService.createRouteTable(req.user!.userId, id, name, routes || []);
    res.status(201).json({ success: true, message: 'Route table berhasil dibuat', data: { routeTable: rt } });
  } catch (err) {
    next(err);
  }
}

export async function associateRouteTable(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const { id, rtId } = req.params;
    const { subnetId } = req.body;
    if (!subnetId) {
      throw new AppError('Subnet ID harus diisi', 400);
    }
    await vpcService.associateRouteTable(req.user!.userId, id, rtId, subnetId);
    res.json({ success: true, message: 'Route table berhasil diasosiasikan' });
  } catch (err) {
    next(err);
  }
}

export async function getTopology(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const { id } = req.params;
    const topology = await vpcService.getTopology(req.user!.userId, id);
    res.json({ success: true, data: { topology } });
  } catch (err) {
    next(err);
  }
}

export async function listSecurityGroups(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const securityGroups = await vpcService.listSecurityGroups(req.user!.userId);
    res.json({ success: true, data: { securityGroups } });
  } catch (err) {
    next(err);
  }
}

export async function createSecurityGroup(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const { vpcId, name, description } = req.body;
    if (!vpcId || !name) {
      throw new AppError('VPC ID dan nama harus diisi', 400);
    }
    const sg = await vpcService.createSecurityGroup(req.user!.userId, vpcId, name, description || '');
    res.status(201).json({ success: true, message: 'Security group berhasil dibuat', data: { securityGroup: sg } });
  } catch (err) {
    next(err);
  }
}

export async function updateSecurityGroupRules(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const { sgId } = req.params;
    const { rules, direction } = req.body;
    if (!rules || !direction) {
      throw new AppError('Rules dan direction harus diisi', 400);
    }
    await vpcService.updateSecurityGroupRules(req.user!.userId, sgId, rules, direction);
    res.json({ success: true, message: 'Rules security group berhasil diperbarui' });
  } catch (err) {
    next(err);
  }
}

export async function checkConnectivity(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const { sgId: id } = req.params;
    const { sourceIp, targetIp, port } = req.body;
    if (!sourceIp || !targetIp || !port) {
      throw new AppError('Source IP, target IP, dan port harus diisi', 400);
    }
    const resource = await vpcService.listSecurityGroups(req.user!.userId);
    const sg = resource.find((s: any) => s.id === id || s.sgId === id);
    if (!sg) throw new AppError('Security Group tidak ditemukan', 404);
    const result = await vpcService.checkConnectivity(sourceIp, targetIp, port, sg.ingress || []);
    res.json({ success: true, data: { connectivity: result } });
  } catch (err) {
    next(err);
  }
}
