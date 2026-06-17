import { Request, Response, NextFunction } from 'express';
import * as cloudwatchService from '../services/cloudwatch.service.js';
import { AppError } from '../utils/errors.js';

export async function putMetricData(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const { namespace, metricName, value, unit, dimensions } = req.body;
    if (!namespace || !metricName || value === undefined) {
      throw new AppError('Namespace, metricName, dan value harus diisi', 400);
    }
    await cloudwatchService.putMetricData(
      req.user!.userId, namespace, metricName, value, unit || 'None', dimensions
    );
    res.status(201).json({ success: true, message: 'Metric data berhasil disimpan' });
  } catch (err) {
    next(err);
  }
}

export async function getMetricData(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const { namespace, metricName, period, stat } = req.query as any;
    if (!namespace || !metricName) {
      throw new AppError('Namespace dan metricName harus diisi', 400);
    }
    const data = await cloudwatchService.getMetricData(
      req.user!.userId, namespace, metricName, period, stat
    );
    res.json({ success: true, data: { metricData: data } });
  } catch (err) {
    next(err);
  }
}

export async function listAlarms(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const alarms = await cloudwatchService.listAlarms(req.user!.userId);
    res.json({ success: true, data: { alarms } });
  } catch (err) {
    next(err);
  }
}

export async function createAlarm(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const { name, metricName, namespace, threshold, operator, actions } = req.body;
    if (!name || !metricName || !namespace || threshold === undefined) {
      throw new AppError('Nama, metricName, namespace, dan threshold harus diisi', 400);
    }
    const alarm = await cloudwatchService.createAlarm(
      req.user!.userId, name, metricName, namespace, threshold, operator || 'GreaterThanThreshold', actions
    );
    res.status(201).json({ success: true, message: 'Alarm berhasil dibuat', data: { alarm } });
  } catch (err) {
    next(err);
  }
}

export async function deleteAlarm(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const { id } = req.params;
    await cloudwatchService.deleteAlarm(req.user!.userId, id);
    res.json({ success: true, message: 'Alarm berhasil dihapus' });
  } catch (err) {
    next(err);
  }
}

export async function listLogGroups(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const logGroups = await cloudwatchService.listLogGroups(req.user!.userId);
    res.json({ success: true, data: { logGroups } });
  } catch (err) {
    next(err);
  }
}

export async function createLogGroup(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const { logGroupName } = req.body;
    if (!logGroupName) throw new AppError('logGroupName harus diisi', 400);
    const result = await cloudwatchService.createLogGroup(req.user!.userId, logGroupName);
    res.status(201).json({ success: true, message: 'Log group berhasil dibuat', data: result });
  } catch (err) {
    next(err);
  }
}

export async function createLogStream(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const { groupName } = req.params;
    const { logStreamName } = req.body;
    if (!logStreamName) throw new AppError('logStreamName harus diisi', 400);
    const result = await cloudwatchService.createLogStream(req.user!.userId, groupName, logStreamName);
    res.status(201).json({ success: true, message: 'Log stream berhasil dibuat', data: result });
  } catch (err) {
    next(err);
  }
}

export async function putLogEvents(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const { groupName, streamName } = req.params;
    const { messages } = req.body;
    if (!messages || !Array.isArray(messages)) {
      throw new AppError('Messages harus berupa array', 400);
    }
    const result = await cloudwatchService.putLogEvents(req.user!.userId, groupName, streamName, messages);
    res.json({ success: true, message: 'Log events berhasil dikirim', data: result });
  } catch (err) {
    next(err);
  }
}

export async function queryLogs(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const { groupName } = req.params;
    const { filterPattern, startTime, endTime } = req.query as any;
    const events = await cloudwatchService.queryLogs(
      req.user!.userId, groupName, filterPattern,
      startTime ? parseInt(startTime, 10) : undefined,
      endTime ? parseInt(endTime, 10) : undefined
    );
    res.json({ success: true, data: { events } });
  } catch (err) {
    next(err);
  }
}

export async function getDashboardMetrics(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const dashboard = await cloudwatchService.getDashboardMetrics(req.user!.userId);
    res.json({ success: true, data: { dashboard } });
  } catch (err) {
    next(err);
  }
}
