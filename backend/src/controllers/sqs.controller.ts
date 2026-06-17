import { Request, Response, NextFunction } from 'express';
import * as sqsService from '../services/sqs.service.js';
import { AppError } from '../utils/errors.js';

export async function listQueues(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const queues = await sqsService.listQueues(req.user!.userId);
    res.json({ success: true, data: { queues } });
  } catch (err) {
    next(err);
  }
}

export async function createQueue(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const { name, isFifo } = req.body;
    if (!name) throw new AppError('Nama queue harus diisi', 400);
    const queue = await sqsService.createQueue(req.user!.userId, name, isFifo || false);
    res.status(201).json({ success: true, message: 'Queue berhasil dibuat', data: { queue } });
  } catch (err) {
    next(err);
  }
}

export async function deleteQueue(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const { id } = req.params;
    await sqsService.deleteQueue(req.user!.userId, id);
    res.json({ success: true, message: 'Queue berhasil dihapus' });
  } catch (err) {
    next(err);
  }
}

export async function sendMessage(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const { id } = req.params;
    const { body, delay } = req.body;
    if (!body) throw new AppError('Message body harus diisi', 400);
    const result = await sqsService.sendMessage(req.user!.userId, id, body, delay);
    res.json({ success: true, message: 'Message berhasil dikirim', data: result });
  } catch (err) {
    next(err);
  }
}

export async function receiveMessages(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const { id } = req.params;
    const { maxMessages, waitTime } = req.body;
    const messages = await sqsService.receiveMessages(req.user!.userId, id, maxMessages || 10, waitTime || 0);
    res.json({ success: true, data: { messages } });
  } catch (err) {
    next(err);
  }
}

export async function deleteMessage(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const { id } = req.params;
    const { receiptHandle } = req.body;
    if (!receiptHandle) throw new AppError('Receipt handle harus diisi', 400);
    await sqsService.deleteMessage(req.user!.userId, id, receiptHandle);
    res.json({ success: true, message: 'Message berhasil dihapus' });
  } catch (err) {
    next(err);
  }
}

export async function purgeQueue(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const { id } = req.params;
    await sqsService.purgeQueue(req.user!.userId, id);
    res.json({ success: true, message: 'Queue berhasil dibersihkan' });
  } catch (err) {
    next(err);
  }
}

export async function getQueueAttributes(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const { id } = req.params;
    const attributes = await sqsService.getQueueAttributes(req.user!.userId, id);
    res.json({ success: true, data: { attributes } });
  } catch (err) {
    next(err);
  }
}

export async function getQueueMetrics(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const { id } = req.params;
    const metrics = await sqsService.getQueueMetrics(req.user!.userId, id);
    res.json({ success: true, data: { metrics } });
  } catch (err) {
    next(err);
  }
}

export async function listTopics(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const topics = await sqsService.listTopics(req.user!.userId);
    res.json({ success: true, data: { topics } });
  } catch (err) {
    next(err);
  }
}

export async function createTopic(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const { name } = req.body;
    if (!name) throw new AppError('Nama topic harus diisi', 400);
    const topic = await sqsService.createTopic(req.user!.userId, name);
    res.status(201).json({ success: true, message: 'Topic berhasil dibuat', data: { topic } });
  } catch (err) {
    next(err);
  }
}

export async function subscribe(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const { arn } = req.params;
    const { protocol, endpoint } = req.body;
    if (!protocol || !endpoint) {
      throw new AppError('Protocol dan endpoint harus diisi', 400);
    }
    const result = await sqsService.subscribe(req.user!.userId, arn, protocol, endpoint);
    res.status(201).json({ success: true, message: 'Subscribe berhasil', data: result });
  } catch (err) {
    next(err);
  }
}

export async function publishToTopic(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const { arn } = req.params;
    const { message } = req.body;
    if (!message) throw new AppError('Message harus diisi', 400);
    const result = await sqsService.publishToTopic(req.user!.userId, arn, message);
    res.json({ success: true, message: 'Message berhasil dipublikasikan', data: result });
  } catch (err) {
    next(err);
  }
}

export async function listSubscriptions(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const { arn } = req.params;
    const subscriptions = await sqsService.listSubscriptions(req.user!.userId, arn);
    res.json({ success: true, data: { subscriptions } });
  } catch (err) {
    next(err);
  }
}

export async function unsubscribe(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const { arn, subArn } = req.params;
    await sqsService.unsubscribe(req.user!.userId, subArn);
    res.json({ success: true, message: 'Unsubscribe berhasil' });
  } catch (err) {
    next(err);
  }
}
