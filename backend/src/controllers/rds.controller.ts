import { Request, Response, NextFunction } from 'express';
import * as rdsService from '../services/rds.service.js';
import { AppError } from '../utils/errors.js';

export async function listInstances(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const instances = await rdsService.listInstances(req.user!.userId);
    res.json({ success: true, data: { instances } });
  } catch (err) {
    next(err);
  }
}

export async function createInstance(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const { name, engine, instanceClass, storage } = req.body;
    if (!name || !engine || !instanceClass) {
      throw new AppError('Nama, engine, dan instance class harus diisi', 400);
    }
    const instance = await rdsService.createInstance(
      req.user!.userId,
      name,
      engine,
      instanceClass,
      storage || 20
    );
    res.status(201).json({ success: true, message: 'Instance RDS berhasil dibuat', data: { instance } });
  } catch (err) {
    next(err);
  }
}

export async function getInstance(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const { id } = req.params;
    const instance = await rdsService.getInstance(id, req.user!.userId);
    res.json({ success: true, data: { instance } });
  } catch (err) {
    next(err);
  }
}

export async function startInstance(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const { id } = req.params;
    await rdsService.startInstance(id, req.user!.userId);
    res.json({ success: true, message: 'Instance RDS berhasil dijalankan' });
  } catch (err) {
    next(err);
  }
}

export async function stopInstance(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const { id } = req.params;
    await rdsService.stopInstance(id, req.user!.userId);
    res.json({ success: true, message: 'Instance RDS berhasil dihentikan' });
  } catch (err) {
    next(err);
  }
}

export async function terminateInstance(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const { id } = req.params;
    await rdsService.terminateInstance(id, req.user!.userId);
    res.json({ success: true, message: 'Instance RDS berhasil dihapus' });
  } catch (err) {
    next(err);
  }
}

export async function createSnapshot(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const { id } = req.params;
    const snapshot = await rdsService.createSnapshot(id, req.user!.userId);
    res.status(201).json({ success: true, message: 'Snapshot berhasil dibuat', data: { snapshot } });
  } catch (err) {
    next(err);
  }
}

export async function restoreFromSnapshot(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const { id, snapshotId } = req.params;
    const result = await rdsService.restoreFromSnapshot(id, req.user!.userId, snapshotId);
    res.json({ success: true, message: 'Instance berhasil direstore dari snapshot', data: { instance: result } });
  } catch (err) {
    next(err);
  }
}

export async function executeQuery(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const { id } = req.params;
    const { query } = req.body;
    if (!query) {
      throw new AppError('Query harus diisi', 400);
    }
    const results = await rdsService.executeQuery(id, req.user!.userId, query);
    res.json({ success: true, data: { results } });
  } catch (err) {
    next(err);
  }
}

export async function getMetrics(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const { id } = req.params;
    const metrics = await rdsService.getMetrics(id, req.user!.userId);
    res.json({ success: true, data: { metrics } });
  } catch (err) {
    next(err);
  }
}
