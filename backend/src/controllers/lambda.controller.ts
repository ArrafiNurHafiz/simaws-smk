import { Request, Response, NextFunction } from 'express';
import * as lambdaService from '../services/lambda.service.js';
import { AppError } from '../utils/errors.js';

export async function listFunctions(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const functions = await lambdaService.listFunctions(req.user!.userId);
    res.json({ success: true, data: { functions } });
  } catch (err) {
    next(err);
  }
}

export async function createFunction(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const { name, runtime, code, handler, envVars } = req.body;
    if (!name || !runtime || !code) {
      throw new AppError('Nama, runtime, dan code harus diisi', 400);
    }
    const fn = await lambdaService.createFunction(
      req.user!.userId,
      name,
      runtime,
      code,
      handler,
      envVars
    );
    res.status(201).json({ success: true, message: 'Lambda function berhasil dibuat', data: { function: fn } });
  } catch (err) {
    next(err);
  }
}

export async function getFunction(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const { id } = req.params;
    const fn = await lambdaService.getFunction(id, req.user!.userId);
    res.json({ success: true, data: { function: fn } });
  } catch (err) {
    next(err);
  }
}

export async function invokeFunction(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const { id } = req.params;
    const { payload } = req.body;
    const result = await lambdaService.invokeFunction(id, req.user!.userId, payload || {});
    res.json({ success: true, message: 'Function berhasil di-invoke', data: { result } });
  } catch (err) {
    next(err);
  }
}

export async function updateCode(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const { id } = req.params;
    const { code } = req.body;
    if (!code) throw new AppError('Code harus diisi', 400);
    const result = await lambdaService.updateCode(id, req.user!.userId, code);
    res.json({ success: true, message: 'Code berhasil diperbarui', data: result });
  } catch (err) {
    next(err);
  }
}

export async function publishVersion(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const { id } = req.params;
    const result = await lambdaService.publishVersion(id, req.user!.userId);
    res.json({ success: true, message: 'Version berhasil dipublish', data: result });
  } catch (err) {
    next(err);
  }
}

export async function deleteFunction(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const { id } = req.params;
    await lambdaService.deleteFunction(id, req.user!.userId);
    res.json({ success: true, message: 'Lambda function berhasil dihapus' });
  } catch (err) {
    next(err);
  }
}

export async function getLogs(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const { id } = req.params;
    const logs = await lambdaService.getLogs(id, req.user!.userId);
    res.json({ success: true, data: { logs } });
  } catch (err) {
    next(err);
  }
}

export async function getMetrics(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const { id } = req.params;
    const metrics = await lambdaService.getMetrics(id, req.user!.userId);
    res.json({ success: true, data: { metrics } });
  } catch (err) {
    next(err);
  }
}
