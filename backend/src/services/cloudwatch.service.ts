import { prisma } from '../lib/prisma.js';
import { config } from '../config.js';
import { AppError, NotFoundError } from '../utils/errors.js';
import { logger } from '../utils/logger.js';

function localstackEndpoint(): string {
  return config.localstack.endpoint;
}

function awsHeaders(): Record<string, string> {
  return {
    'Content-Type': 'application/x-amz-json-1.1',
    'X-Amz-Target': '',
    'Authorization': `AWS4-HMAC-SHA256 Credential=${config.localstack.accessKeyId}/20240101/${config.localstack.region}/logs/aws4_request`,
    'X-Amz-Date': new Date().toISOString().replace(/[:-]/g, '').substring(0, 15) + 'Z',
  };
}

async function localstackPost(target: string, body: any): Promise<any> {
  const url = `${localstackEndpoint()}/`;
  const headers = awsHeaders();
  headers['X-Amz-Target'] = target;

  const res = await fetch(url, {
    method: 'POST',
    headers,
    body: JSON.stringify(body),
  });

  if (!res.ok) {
    const text = await res.text();
    if (!text.includes('AlreadyExists')) {
      throw new AppError(`LocalStack error: ${text}`, 500);
    }
  }

  const text = await res.text();
  if (!text) return {};
  return JSON.parse(text);
}

export async function putMetricData(
  userId: string,
  namespace: string,
  metricName: string,
  value: number,
  unit: string,
  dimensions?: Record<string, string>
): Promise<void> {
  const metricKey = `${namespace}:${metricName}`;

  const existing = await prisma.awsResource.findFirst({
    where: { userId, type: 'cloudwatch-metric', name: metricKey },
  });

  const dataPoint = {
    timestamp: new Date().toISOString(),
    value,
    unit,
    dimensions: dimensions || {},
  };

  if (existing) {
    const cfg = existing.config as any;
    const dataPoints = cfg.dataPoints || [];
    dataPoints.push(dataPoint);
    const maxRetention = 1000;
    const trimmed = dataPoints.length > maxRetention ? dataPoints.slice(-maxRetention) : dataPoints;

    await prisma.awsResource.update({
      where: { id: existing.id },
      data: { config: { ...cfg, dataPoints: trimmed } },
    });
  } else {
    await prisma.awsResource.create({
      data: {
        type: 'cloudwatch-metric',
        name: metricKey,
        config: { namespace, metricName, dataPoints: [dataPoint] } as any,
        status: 'RUNNING',
        userId,
      },
    });
  }

  logger.info(`CloudWatch metric: ${metricKey} = ${value} ${unit}`);
}

export async function getMetricData(
  userId: string,
  namespace: string,
  metricName: string,
  period: string = '1m',
  stat: string = 'average'
): Promise<any[]> {
  const metricKey = `${namespace}:${metricName}`;
  const resource = await prisma.awsResource.findFirst({
    where: { userId, type: 'cloudwatch-metric', name: metricKey },
  });

  if (!resource) return [];

  const cfg = resource.config as any;
  const dataPoints = cfg.dataPoints || [];

  const periodMs: Record<string, number> = {
    '1m': 60000, '5m': 300000, '15m': 900000, '1h': 3600000, '1d': 86400000,
  };

  const periodDuration = periodMs[period] || 60000;
  const buckets: Record<string, number[]> = {};

  for (const dp of dataPoints) {
    const ts = new Date(dp.timestamp).getTime();
    const bucketKey = Math.floor(ts / periodDuration) * periodDuration;
    if (!buckets[bucketKey]) buckets[bucketKey] = [];
    buckets[bucketKey].push(dp.value);
  }

  return Object.entries(buckets)
    .map(([timestamp, values]) => {
      let value: number;
      if (stat === 'average') value = values.reduce((a, b) => a + b, 0) / values.length;
      else if (stat === 'sum') value = values.reduce((a, b) => a + b, 0);
      else if (stat === 'max') value = Math.max(...values);
      else if (stat === 'min') value = Math.min(...values);
      else value = values[values.length - 1];
      return { timestamp: new Date(parseInt(timestamp, 10)).toISOString(), value: Math.round(value * 100) / 100 };
    })
    .sort((a, b) => a.timestamp.localeCompare(b.timestamp));
}

export async function createAlarm(
  userId: string,
  name: string,
  metricName: string,
  namespace: string,
  threshold: number,
  operator: string,
  actions: string[]
): Promise<any> {
  const alarmId = `alarm-${crypto.randomUUID().substring(0, 8)}`;

  const resource = await prisma.awsResource.create({
    data: {
      type: 'cloudwatch-alarm',
      name,
      config: {
        alarmId, metricName, namespace, threshold, operator,
        actions: actions || [],
        state: 'OK',
        stateUpdatedAt: new Date().toISOString(),
        evaluated: false,
      } as any,
      status: 'RUNNING',
      userId,
    },
  });

  logger.info(`CloudWatch alarm created: ${resource.id} (${name})`);
  return { id: resource.id, alarmId, name, metricName, namespace, threshold, operator, state: 'OK' };
}

export async function listAlarms(userId: string): Promise<any[]> {
  const resources = await prisma.awsResource.findMany({
    where: { userId, type: 'cloudwatch-alarm' },
    orderBy: { createdAt: 'desc' },
  });

  return resources.map((r) => {
    const cfg = r.config as any;
    return {
      id: r.id,
      alarmId: cfg?.alarmId || '',
      name: r.name,
      metricName: cfg?.metricName || '',
      namespace: cfg?.namespace || '',
      threshold: cfg?.threshold || 0,
      operator: cfg?.operator || 'GreaterThanThreshold',
      state: cfg?.state || 'OK',
      stateUpdatedAt: cfg?.stateUpdatedAt || null,
      actions: cfg?.actions || [],
    };
  });
}

export async function deleteAlarm(userId: string, alarmId: string): Promise<void> {
  const resource = await prisma.awsResource.findFirst({
    where: { id: alarmId, userId, type: 'cloudwatch-alarm' },
  });
  if (!resource) throw new NotFoundError('Alarm tidak ditemukan');
  await prisma.awsResource.delete({ where: { id: alarmId } });
}

export async function evaluateAlarms(): Promise<void> {
  const alarms = await prisma.awsResource.findMany({
    where: { type: 'cloudwatch-alarm', status: 'RUNNING' },
  });

  for (const alarm of alarms) {
    const cfg = alarm.config as any;
    const metricKey = `${cfg.namespace}:${cfg.metricName}`;

    const metricResource = await prisma.awsResource.findFirst({
      where: { type: 'cloudwatch-metric', name: metricKey, userId: alarm.userId },
    });

    if (!metricResource) continue;

    const metricCfg = metricResource.config as any;
    const dataPoints = metricCfg.dataPoints || [];
    if (dataPoints.length === 0) continue;

    const latestValue = dataPoints[dataPoints.length - 1].value;
    let breached = false;

    if (cfg.operator === 'GreaterThanThreshold' && latestValue > cfg.threshold) breached = true;
    if (cfg.operator === 'LessThanThreshold' && latestValue < cfg.threshold) breached = true;
    if (cfg.operator === 'GreaterThanOrEqualToThreshold' && latestValue >= cfg.threshold) breached = true;
    if (cfg.operator === 'LessThanOrEqualToThreshold' && latestValue <= cfg.threshold) breached = true;

    const newState = breached ? 'ALARM' : 'OK';

    if (newState !== cfg.state) {
      await prisma.awsResource.update({
        where: { id: alarm.id },
        data: {
          config: { ...cfg, state: newState, stateUpdatedAt: new Date().toISOString(), evaluated: true },
        },
      });

      await prisma.notification.create({
        data: {
          title: `Alarm: ${alarm.name} ${newState}`,
          message: `Alarm "${alarm.name}" sekarang ${newState}`,
          userId: alarm.userId,
        },
      });

      logger.info(`Alarm ${alarm.name} state changed to ${newState}`);
    }
  }
}

export async function createLogGroup(userId: string, logGroupName: string): Promise<any> {
  try {
    await localstackPost('Logs_20140328.CreateLogGroup', { logGroupName });
  } catch {}

  await prisma.awsResource.create({
    data: {
      type: 'cloudwatch-log-group',
      name: logGroupName,
      config: { logGroupName, streams: [] } as any,
      status: 'RUNNING',
      userId,
    },
  });

  return { logGroupName };
}

export async function createLogStream(
  userId: string,
  logGroupName: string,
  logStreamName: string
): Promise<any> {
  try {
    await localstackPost('Logs_20140328.CreateLogStream', { logGroupName, logStreamName });
  } catch {}

  const existingGroup = await prisma.awsResource.findFirst({
    where: { userId, type: 'cloudwatch-log-group', name: logGroupName },
  });

  if (existingGroup) {
    const cfg = existingGroup.config as any;
    const streams = cfg.streams || [];
    if (!streams.includes(logStreamName)) {
      streams.push(logStreamName);
      await prisma.awsResource.update({
        where: { id: existingGroup.id },
        data: { config: { ...cfg, streams } },
      });
    }
  }

  return { logGroupName, logStreamName };
}

export async function putLogEvents(
  userId: string,
  logGroupName: string,
  logStreamName: string,
  messages: string[]
): Promise<any> {
  const logEvents = messages.map((msg) => ({
    timestamp: Date.now(),
    message: msg,
  }));

  try {
    const result = await localstackPost('Logs_20140328.PutLogEvents', {
      logGroupName,
      logStreamName,
      logEvents,
    });
    return { nextSequenceToken: result.nextSequenceToken };
  } catch (err: any) {
    throw new AppError(`Gagal put log events: ${err.message}`, 500);
  }
}

export async function queryLogs(
  userId: string,
  logGroupName: string,
  filterPattern?: string,
  startTime?: number,
  endTime?: number
): Promise<any[]> {
  try {
    const result = await localstackPost('Logs_20140328.FilterLogEvents', {
      logGroupName,
      filterPattern: filterPattern || '',
      startTime: startTime || Date.now() - 3600000,
      endTime: endTime || Date.now(),
    });
    return (result.events || []).map((e: any) => ({
      timestamp: e.timestamp ? new Date(e.timestamp).toISOString() : '',
      message: e.message || '',
      logStreamName: e.logStreamName || '',
    }));
  } catch (err: any) {
    throw new AppError(`Gagal query logs: ${err.message}`, 500);
  }
}

export async function listLogGroups(userId: string): Promise<any[]> {
  const resources = await prisma.awsResource.findMany({
    where: { userId, type: 'cloudwatch-log-group' },
    orderBy: { createdAt: 'desc' },
  });

  let localstackNames: string[] = [];
  try {
    const result = await localstackPost('Logs_20140328.DescribeLogGroups', {});
    localstackNames = (result.logGroups || []).map((g: any) => g.logGroupName);
  } catch {}

  return resources.map((r) => {
    const cfg = r.config as any;
    return {
      logGroupName: r.name,
      streams: cfg?.streams || [],
      existsInLocalstack: localstackNames.includes(r.name),
      createdAt: r.createdAt,
    };
  });
}

export async function getDashboardMetrics(userId: string): Promise<any> {
  const metrics = await prisma.awsResource.findMany({
    where: { userId, type: 'cloudwatch-metric' },
  });

  const alarms = await prisma.awsResource.findMany({
    where: { userId, type: 'cloudwatch-alarm' },
  });

  const logGroups = await prisma.awsResource.findMany({
    where: { userId, type: 'cloudwatch-log-group' },
  });

  const metricsData: Record<string, { count: number; latestValue: number; unit: string }> = {};
  for (const m of metrics) {
    const cfg = m.config as any;
    const points = cfg.dataPoints || [];
    const last = points.length > 0 ? points[points.length - 1] : null;
    metricsData[m.name] = {
      count: points.length,
      latestValue: last?.value || 0,
      unit: last?.unit || 'None',
    };
  }

  return {
    totalMetrics: metrics.length,
    totalAlarms: alarms.length,
    alarmStates: {
      OK: alarms.filter((a) => (a.config as any)?.state === 'OK').length,
      ALARM: alarms.filter((a) => (a.config as any)?.state === 'ALARM').length,
      INSUFFICIENT_DATA: alarms.filter((a) => (a.config as any)?.state === 'INSUFFICIENT_DATA').length,
    },
    totalLogGroups: logGroups.length,
    metrics: metricsData,
  };
}
