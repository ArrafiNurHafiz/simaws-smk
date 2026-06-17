import {
  LambdaClient,
  CreateFunctionCommand,
  InvokeCommand,
  ListFunctionsCommand,
  DeleteFunctionCommand,
  UpdateFunctionCodeCommand,
  PublishVersionCommand,
} from '@aws-sdk/client-lambda';
import { prisma } from '../lib/prisma.js';
import { config } from '../config.js';
import { AppError, NotFoundError } from '../utils/errors.js';
import { logger } from '../utils/logger.js';
import * as fs from 'fs';
import * as path from 'path';
import * as os from 'os';
import { execSync } from 'child_process';

const RUNTIMES = ['nodejs18.x', 'python3.11'] as const;

function createLambdaClient(): LambdaClient {
  return new LambdaClient({
    endpoint: config.localstack.endpoint,
    region: config.localstack.region,
    credentials: {
      accessKeyId: config.localstack.accessKeyId,
      secretAccessKey: config.localstack.secretAccessKey,
    },
  });
}

function createZipBuffer(code: string, runtime: string): Buffer {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'lambda-'));
  const ext = runtime.startsWith('node') ? 'js' : 'py';
  const filename = runtime.startsWith('node') ? 'index.js' : 'lambda_function.py';
  const filePath = path.join(tmpDir, filename);

  try {
    fs.writeFileSync(filePath, code);

    if (runtime.startsWith('node')) {
      const pkgJson = JSON.stringify({ name: 'function', version: '1.0.0', main: 'index.js' });
      fs.writeFileSync(path.join(tmpDir, 'package.json'), pkgJson);
    }

    const zipPath = path.join(tmpDir, 'function.zip');
    execSync(`cd "${tmpDir}" && zip -r "${zipPath}" .`, { timeout: 10000 });

    const zipBuffer = fs.readFileSync(zipPath);
    return zipBuffer;
  } finally {
    try {
      fs.rmSync(tmpDir, { recursive: true, force: true });
    } catch {}
  }
}

export async function createFunction(
  userId: string,
  name: string,
  runtime: string,
  code: string,
  handler: string,
  envVars?: Record<string, string>
): Promise<any> {
  if (!RUNTIMES.includes(runtime as any)) {
    throw new AppError(`Runtime tidak valid: ${runtime}. Pilihan: ${RUNTIMES.join(', ')}`, 400);
  }

  const client = createLambdaClient();
  const zipBuffer = createZipBuffer(code, runtime);

  const handlerVal = handler || (runtime.startsWith('node') ? 'index.handler' : 'lambda_function.handler');

  try {
    const cmd = new CreateFunctionCommand({
      FunctionName: `${name}-${userId.substring(0, 8)}`,
      Runtime: runtime as any,
      Role: 'arn:aws:iam::000000000000:role/lambda-role',
      Handler: handlerVal,
      Code: { ZipFile: zipBuffer },
      Environment: { Variables: envVars || {} },
      Publish: true,
    });

    const result = await client.send(cmd);

    const executions: any[] = [];

    const resource = await prisma.awsResource.create({
      data: {
        type: 'lambda',
        name,
        config: {
          runtime,
          handler: handlerVal,
          functionArn: result.FunctionArn,
          functionName: result.FunctionName,
          lastModified: result.LastModified,
          code,
          envVars: envVars || {},
          executions,
          metrics: {
            totalInvocations: 0,
            avgExecutionTime: 0,
          },
        } as any,
        status: 'RUNNING',
        userId,
      },
    });

    logger.info(`Lambda function created: ${resource.id} (${name}) by user ${userId}`);
    return {
      id: resource.id,
      name,
      runtime,
      handler: handlerVal,
      functionArn: result.FunctionArn,
      functionName: result.FunctionName,
      lastModified: result.LastModified,
    };
  } catch (err: any) {
    throw new AppError(`Gagal membuat Lambda function: ${err.message}`, 500);
  }
}

export async function invokeFunction(
  resourceId: string,
  userId: string,
  payload: any
): Promise<any> {
  const resource = await prisma.awsResource.findFirst({
    where: { id: resourceId, userId, type: 'lambda' },
  });
  if (!resource) throw new NotFoundError('Lambda function tidak ditemukan');

  const config_data = resource.config as any;
  const client = createLambdaClient();
  const startTime = Date.now();

  try {
    const cmd = new InvokeCommand({
      FunctionName: config_data.functionName,
      Payload: Buffer.from(JSON.stringify(payload)),
      LogType: 'Tail',
    });

    const result = await client.send(cmd);
    const executionTime = Date.now() - startTime;

    let responsePayload: any = {};
    if (result.Payload) {
      const decoded = Buffer.from(result.Payload).toString('utf-8');
      try {
        responsePayload = JSON.parse(decoded);
      } catch {
        responsePayload = { raw: decoded };
      }
    }

    let logs = '';
    if (result.LogResult) {
      logs = Buffer.from(result.LogResult, 'base64').toString('utf-8');
    }

    const execution = {
      timestamp: new Date().toISOString(),
      executionTime,
      payload,
      response: responsePayload,
      statusCode: result.StatusCode || 200,
      logs,
    };

    const executions = config_data.executions || [];
    executions.push(execution);

    const totalInvocations = executions.length;
    const avgExecutionTime = executions.reduce((sum: number, e: any) => sum + e.executionTime, 0) / totalInvocations;

    await prisma.awsResource.update({
      where: { id: resourceId },
      data: {
        config: {
          ...config_data,
          executions,
          metrics: { totalInvocations, avgExecutionTime },
        },
      },
    });

    return {
      statusCode: result.StatusCode,
      payload: responsePayload,
      executionTime,
      logs,
    };
  } catch (err: any) {
    throw new AppError(`Gagal invoke Lambda: ${err.message}`, 500);
  }
}

export async function listFunctions(userId: string): Promise<any[]> {
  const resources = await prisma.awsResource.findMany({
    where: { userId, type: 'lambda' },
    orderBy: { createdAt: 'desc' },
  });

  const client = createLambdaClient();
  let localstackFunctions: string[] = [];
  try {
    const cmd = new ListFunctionsCommand({});
    const result = await client.send(cmd);
    localstackFunctions = (result.Functions || []).map((f) => f.FunctionName || '');
  } catch {}

  return resources.map((r) => {
    const cfg = r.config as any;
    return {
      id: r.id,
      name: r.name,
      runtime: cfg?.runtime || '',
      handler: cfg?.handler || '',
      functionArn: cfg?.functionArn || '',
      functionName: cfg?.functionName || '',
      lastInvoked: cfg?.executions?.length > 0 ? cfg.executions[cfg.executions.length - 1].timestamp : null,
      totalInvocations: cfg?.metrics?.totalInvocations || 0,
      existsInLocalstack: localstackFunctions.includes(cfg?.functionName),
      status: r.status,
      createdAt: r.createdAt,
    };
  });
}

export async function getFunction(resourceId: string, userId: string): Promise<any> {
  const resource = await prisma.awsResource.findFirst({
    where: { id: resourceId, userId, type: 'lambda' },
  });
  if (!resource) throw new NotFoundError('Lambda function tidak ditemukan');

  const cfg = resource.config as any;
  return {
    id: resource.id,
    name: resource.name,
    runtime: cfg?.runtime || '',
    handler: cfg?.handler || '',
    functionArn: cfg?.functionArn || '',
    functionName: cfg?.functionName || '',
    code: cfg?.code || '',
    envVars: cfg?.envVars || {},
    metrics: cfg?.metrics || { totalInvocations: 0, avgExecutionTime: 0 },
    status: resource.status,
    createdAt: resource.createdAt,
  };
}

export async function deleteFunction(resourceId: string, userId: string): Promise<void> {
  const resource = await prisma.awsResource.findFirst({
    where: { id: resourceId, userId, type: 'lambda' },
  });
  if (!resource) throw new NotFoundError('Lambda function tidak ditemukan');

  const config_data = resource.config as any;
  const client = createLambdaClient();

  try {
    const cmd = new DeleteFunctionCommand({
      FunctionName: config_data.functionName,
    });
    await client.send(cmd);
  } catch (err: any) {
    logger.warn(`Failed to delete Lambda from LocalStack: ${err.message}`);
  }

  await prisma.awsResource.update({
    where: { id: resourceId },
    data: { status: 'TERMINATED', terminatedAt: new Date() },
  });
}

export async function updateCode(
  resourceId: string,
  userId: string,
  code: string
): Promise<any> {
  const resource = await prisma.awsResource.findFirst({
    where: { id: resourceId, userId, type: 'lambda' },
  });
  if (!resource) throw new NotFoundError('Lambda function tidak ditemukan');

  const config_data = resource.config as any;
  const client = createLambdaClient();
  const zipBuffer = createZipBuffer(code, config_data.runtime);

  try {
    const cmd = new UpdateFunctionCodeCommand({
      FunctionName: config_data.functionName,
      ZipFile: zipBuffer,
    });
    const result = await client.send(cmd);

    await prisma.awsResource.update({
      where: { id: resourceId },
      data: {
        config: { ...config_data, code, lastModified: result.LastModified },
      },
    });

    return { lastModified: result.LastModified, functionArn: result.FunctionArn };
  } catch (err: any) {
    throw new AppError(`Gagal update code Lambda: ${err.message}`, 500);
  }
}

export async function publishVersion(resourceId: string, userId: string): Promise<any> {
  const resource = await prisma.awsResource.findFirst({
    where: { id: resourceId, userId, type: 'lambda' },
  });
  if (!resource) throw new NotFoundError('Lambda function tidak ditemukan');

  const config_data = resource.config as any;
  const client = createLambdaClient();

  try {
    const cmd = new PublishVersionCommand({
      FunctionName: config_data.functionName,
    });
    const result = await client.send(cmd);

    return {
      version: result.Version,
      functionArn: result.FunctionArn,
    };
  } catch (err: any) {
    throw new AppError(`Gagal publish version: ${err.message}`, 500);
  }
}

export async function getLogs(resourceId: string, userId: string): Promise<any[]> {
  const resource = await prisma.awsResource.findFirst({
    where: { id: resourceId, userId, type: 'lambda' },
  });
  if (!resource) throw new NotFoundError('Lambda function tidak ditemukan');

  const config_data = resource.config as any;
  return config_data.executions || [];
}

export async function getMetrics(resourceId: string, userId: string): Promise<any> {
  const resource = await prisma.awsResource.findFirst({
    where: { id: resourceId, userId, type: 'lambda' },
  });
  if (!resource) throw new NotFoundError('Lambda function tidak ditemukan');

  const config_data = resource.config as any;
  const executions = config_data.executions || [];

  if (executions.length === 0) {
    return {
      totalInvocations: 0,
      avgExecutionTime: 0,
      coldStartTime: 0,
      memoryUsed: 0,
    };
  }

  const executionTimes = executions.map((e: any) => e.executionTime);
  return {
    totalInvocations: executions.length,
    avgExecutionTime: Math.round(executionTimes.reduce((a: number, b: number) => a + b, 0) / executionTimes.length),
    coldStartTime: executionTimes[0] || 0,
    lastExecutionTime: executionTimes[executionTimes.length - 1],
  };
}
