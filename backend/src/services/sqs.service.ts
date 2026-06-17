import {
  SQSClient,
  CreateQueueCommand,
  GetQueueUrlCommand,
  SendMessageCommand,
  ReceiveMessageCommand,
  DeleteMessageCommand,
  PurgeQueueCommand,
  ListQueuesCommand,
  GetQueueAttributesCommand,
  DeleteQueueCommand,
} from '@aws-sdk/client-sqs';
import {
  SNSClient,
  CreateTopicCommand,
  PublishCommand,
  SubscribeCommand,
  ListTopicsCommand,
  ListSubscriptionsByTopicCommand,
  UnsubscribeCommand,
} from '@aws-sdk/client-sns';
import { prisma } from '../lib/prisma.js';
import { config } from '../config.js';
import { AppError, NotFoundError } from '../utils/errors.js';
import { logger } from '../utils/logger.js';

function createSqsClient(): SQSClient {
  return new SQSClient({
    endpoint: config.localstack.endpoint,
    region: config.localstack.region,
    credentials: {
      accessKeyId: config.localstack.accessKeyId,
      secretAccessKey: config.localstack.secretAccessKey,
    },
  });
}

function createSnsClient(): SNSClient {
  return new SNSClient({
    endpoint: config.localstack.endpoint,
    region: config.localstack.region,
    credentials: {
      accessKeyId: config.localstack.accessKeyId,
      secretAccessKey: config.localstack.secretAccessKey,
    },
  });
}

export async function createQueue(
  userId: string,
  name: string,
  isFifo: boolean = false
): Promise<any> {
  const client = createSqsClient();
  const queueName = isFifo ? `${name}.fifo` : name;

  try {
    const cmd = new CreateQueueCommand({
      QueueName: queueName,
      Attributes: isFifo ? {
        FifoQueue: 'true',
        ContentBasedDeduplication: 'true',
      } : {},
    });
    const result = await client.send(cmd);

    const resource = await prisma.awsResource.create({
      data: {
        type: 'sqs-queue',
        name: queueName,
        config: {
          queueUrl: result.QueueUrl,
          queueName,
          isFifo,
          messageCount: 0,
        } as any,
        status: 'RUNNING',
        userId,
      },
    });

    logger.info(`SQS queue created: ${resource.id} (${queueName}) by user ${userId}`);
    return { id: resource.id, queueUrl: result.QueueUrl, queueName, isFifo };
  } catch (err: any) {
    throw new AppError(`Gagal membuat queue: ${err.message}`, 500);
  }
}

export async function listQueues(userId: string): Promise<any[]> {
  const resources = await prisma.awsResource.findMany({
    where: { userId, type: 'sqs-queue' },
    orderBy: { createdAt: 'desc' },
  });

  const client = createSqsClient();
  let allQueueUrls: string[] = [];
  try {
    const cmd = new ListQueuesCommand({});
    const result = await client.send(cmd);
    allQueueUrls = result.QueueUrls || [];
  } catch {}

  return resources.map((r) => {
    const cfg = r.config as any;
    return {
      id: r.id,
      queueUrl: cfg?.queueUrl || '',
      queueName: cfg?.queueName || r.name,
      isFifo: cfg?.isFifo || false,
      existsInLocalstack: allQueueUrls.includes(cfg?.queueUrl),
      createdAt: r.createdAt,
    };
  });
}

export async function getQueueUrl(userId: string, queueName: string): Promise<string> {
  const client = createSqsClient();
  try {
    const cmd = new GetQueueUrlCommand({ QueueName: queueName });
    const result = await client.send(cmd);
    return result.QueueUrl || '';
  } catch (err: any) {
    throw new AppError(`Gagal mendapatkan queue URL: ${err.message}`, 500);
  }
}

export async function sendMessage(
  userId: string,
  queueId: string,
  messageBody: string,
  delay?: number
): Promise<any> {
  const resource = await prisma.awsResource.findFirst({
    where: { id: queueId, userId, type: 'sqs-queue' },
  });
  if (!resource) throw new NotFoundError('Queue tidak ditemukan');

  const cfg = resource.config as any;
  const client = createSqsClient();

  try {
    const cmd = new SendMessageCommand({
      QueueUrl: cfg.queueUrl,
      MessageBody: messageBody,
      DelaySeconds: delay || 0,
    });
    const result = await client.send(cmd);

    const messageCount = (cfg.messageCount || 0) + 1;
    await prisma.awsResource.update({
      where: { id: queueId },
      data: { config: { ...cfg, messageCount } },
    });

    return {
      messageId: result.MessageId,
      md5OfBody: result.MD5OfMessageBody,
    };
  } catch (err: any) {
    throw new AppError(`Gagal mengirim message: ${err.message}`, 500);
  }
}

export async function receiveMessages(
  userId: string,
  queueId: string,
  maxMessages: number = 10,
  waitTime: number = 0
): Promise<any[]> {
  const resource = await prisma.awsResource.findFirst({
    where: { id: queueId, userId, type: 'sqs-queue' },
  });
  if (!resource) throw new NotFoundError('Queue tidak ditemukan');

  const cfg = resource.config as any;
  const client = createSqsClient();

  try {
    const cmd = new ReceiveMessageCommand({
      QueueUrl: cfg.queueUrl,
      MaxNumberOfMessages: Math.min(maxMessages, 10),
      WaitTimeSeconds: waitTime,
      AttributeNames: ['All'],
      MessageAttributeNames: ['All'],
    });
    const result = await client.send(cmd);

    return (result.Messages || []).map((msg) => ({
      messageId: msg.MessageId,
      receiptHandle: msg.ReceiptHandle,
      body: msg.Body,
      attributes: msg.Attributes,
      md5OfBody: msg.MD5OfBody,
    }));
  } catch (err: any) {
    throw new AppError(`Gagal menerima messages: ${err.message}`, 500);
  }
}

export async function deleteMessage(
  userId: string,
  queueId: string,
  receiptHandle: string
): Promise<void> {
  const resource = await prisma.awsResource.findFirst({
    where: { id: queueId, userId, type: 'sqs-queue' },
  });
  if (!resource) throw new NotFoundError('Queue tidak ditemukan');

  const cfg = resource.config as any;
  const client = createSqsClient();

  try {
    const cmd = new DeleteMessageCommand({
      QueueUrl: cfg.queueUrl,
      ReceiptHandle: receiptHandle,
    });
    await client.send(cmd);
  } catch (err: any) {
    throw new AppError(`Gagal menghapus message: ${err.message}`, 500);
  }
}

export async function purgeQueue(userId: string, queueId: string): Promise<void> {
  const resource = await prisma.awsResource.findFirst({
    where: { id: queueId, userId, type: 'sqs-queue' },
  });
  if (!resource) throw new NotFoundError('Queue tidak ditemukan');

  const cfg = resource.config as any;
  const client = createSqsClient();

  try {
    const cmd = new PurgeQueueCommand({ QueueUrl: cfg.queueUrl });
    await client.send(cmd);

    await prisma.awsResource.update({
      where: { id: queueId },
      data: { config: { ...cfg, messageCount: 0 } },
    });
  } catch (err: any) {
    throw new AppError(`Gagal purge queue: ${err.message}`, 500);
  }
}

export async function getQueueAttributes(userId: string, queueId: string): Promise<any> {
  const resource = await prisma.awsResource.findFirst({
    where: { id: queueId, userId, type: 'sqs-queue' },
  });
  if (!resource) throw new NotFoundError('Queue tidak ditemukan');

  const cfg = resource.config as any;
  const client = createSqsClient();

  try {
    const cmd = new GetQueueAttributesCommand({
      QueueUrl: cfg.queueUrl,
      AttributeNames: ['All'],
    });
    const result = await client.send(cmd);
    return result.Attributes || {};
  } catch (err: any) {
    throw new AppError(`Gagal mendapatkan attributes: ${err.message}`, 500);
  }
}

export async function deleteQueue(userId: string, queueId: string): Promise<void> {
  const resource = await prisma.awsResource.findFirst({
    where: { id: queueId, userId, type: 'sqs-queue' },
  });
  if (!resource) throw new NotFoundError('Queue tidak ditemukan');

  const cfg = resource.config as any;
  const client = createSqsClient();

  try {
    const cmd = new DeleteQueueCommand({ QueueUrl: cfg.queueUrl });
    await client.send(cmd);
  } catch (err: any) {
    logger.warn(`Failed to delete queue from LocalStack: ${err.message}`);
  }

  await prisma.awsResource.delete({ where: { id: queueId } });
}

export async function getQueueMetrics(userId: string, queueId: string): Promise<any> {
  const resource = await prisma.awsResource.findFirst({
    where: { id: queueId, userId, type: 'sqs-queue' },
  });
  if (!resource) throw new NotFoundError('Queue tidak ditemukan');

  const cfg = resource.config as any;
  const client = createSqsClient();

  try {
    const cmd = new GetQueueAttributesCommand({
      QueueUrl: cfg.queueUrl,
      AttributeNames: ['ApproximateNumberOfMessages', 'ApproximateNumberOfMessagesNotVisible', 'ApproximateNumberOfMessagesDelayed', 'CreatedTimestamp', 'LastModifiedTimestamp'],
    });
    const result = await client.send(cmd);
    return {
      approximateNumberOfMessages: parseInt(result.Attributes?.ApproximateNumberOfMessages || '0', 10),
      approximateNumberOfMessagesNotVisible: parseInt(result.Attributes?.ApproximateNumberOfMessagesNotVisible || '0', 10),
      approximateNumberOfMessagesDelayed: parseInt(result.Attributes?.ApproximateNumberOfMessagesDelayed || '0', 10),
      createdTimestamp: result.Attributes?.CreatedTimestamp || '',
      lastModifiedTimestamp: result.Attributes?.LastModifiedTimestamp || '',
    };
  } catch (err: any) {
    throw new AppError(`Gagal mendapatkan metrics: ${err.message}`, 500);
  }
}

export async function createTopic(userId: string, name: string): Promise<any> {
  const client = createSnsClient();

  try {
    const cmd = new CreateTopicCommand({ Name: name });
    const result = await client.send(cmd);

    const resource = await prisma.awsResource.create({
      data: {
        type: 'sns-topic',
        name,
        config: {
          topicArn: result.TopicArn,
          topicName: name,
          subscriptions: [],
        } as any,
        status: 'RUNNING',
        userId,
      },
    });

    logger.info(`SNS topic created: ${resource.id} (${name}) by user ${userId}`);
    return { id: resource.id, topicArn: result.TopicArn, topicName: name };
  } catch (err: any) {
    throw new AppError(`Gagal membuat topic: ${err.message}`, 500);
  }
}

export async function listTopics(userId: string): Promise<any[]> {
  const resources = await prisma.awsResource.findMany({
    where: { userId, type: 'sns-topic' },
    orderBy: { createdAt: 'desc' },
  });

  const client = createSnsClient();
  let topicArns: string[] = [];
  try {
    const cmd = new ListTopicsCommand({});
    const result = await client.send(cmd);
    topicArns = (result.Topics || []).map((t) => t.TopicArn || '');
  } catch {}

  return resources.map((r) => {
    const cfg = r.config as any;
    return {
      id: r.id,
      topicArn: cfg?.topicArn || '',
      topicName: cfg?.topicName || r.name,
      subscriptionCount: (cfg?.subscriptions || []).length,
      existsInLocalstack: topicArns.includes(cfg?.topicArn),
      createdAt: r.createdAt,
    };
  });
}

export async function subscribe(
  userId: string,
  topicArn: string,
  protocol: string,
  endpoint: string
): Promise<any> {
  const client = createSnsClient();

  try {
    const cmd = new SubscribeCommand({
      TopicArn: topicArn,
      Protocol: protocol,
      Endpoint: endpoint,
    });
    const result = await client.send(cmd);

    const resource = await prisma.awsResource.findFirst({
      where: { userId, type: 'sns-topic', config: { path: ['topicArn'], equals: topicArn } },
    });

    if (resource) {
      const cfg = resource.config as any;
      const subscriptions = cfg.subscriptions || [];
      subscriptions.push({
        subscriptionArn: result.SubscriptionArn,
        protocol,
        endpoint,
        createdAt: new Date().toISOString(),
      });
      await prisma.awsResource.update({
        where: { id: resource.id },
        data: { config: { ...cfg, subscriptions } },
      });
    }

    return { subscriptionArn: result.SubscriptionArn };
  } catch (err: any) {
    throw new AppError(`Gagal subscribe: ${err.message}`, 500);
  }
}

export async function publishToTopic(
  userId: string,
  topicArn: string,
  message: string
): Promise<any> {
  const client = createSnsClient();

  try {
    const cmd = new PublishCommand({
      TopicArn: topicArn,
      Message: message,
    });
    const result = await client.send(cmd);
    return { messageId: result.MessageId };
  } catch (err: any) {
    throw new AppError(`Gagal publish: ${err.message}`, 500);
  }
}

export async function listSubscriptions(userId: string, topicArn: string): Promise<any[]> {
  const client = createSnsClient();

  try {
    const cmd = new ListSubscriptionsByTopicCommand({ TopicArn: topicArn });
    const result = await client.send(cmd);
    return (result.Subscriptions || []).map((sub) => ({
      subscriptionArn: sub.SubscriptionArn,
      protocol: sub.Protocol,
      endpoint: sub.Endpoint,
      topicArn: sub.TopicArn,
    }));
  } catch (err: any) {
    throw new AppError(`Gagal list subscriptions: ${err.message}`, 500);
  }
}

export async function unsubscribe(userId: string, subscriptionArn: string): Promise<void> {
  const client = createSnsClient();

  try {
    const cmd = new UnsubscribeCommand({ SubscriptionArn: subscriptionArn });
    await client.send(cmd);
  } catch (err: any) {
    throw new AppError(`Gagal unsubscribe: ${err.message}`, 500);
  }
}
