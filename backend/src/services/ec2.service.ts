import Docker from 'dockerode';
import { prisma } from '../lib/prisma.js';
import { config } from '../config.js';
import { AppError, NotFoundError } from '../utils/errors.js';
import { logger } from '../utils/logger.js';
import { AMI_MAP, INSTANCE_TYPES } from '../constants/ec2.constants.js';
import type { Readable } from 'stream';

export interface SecurityGroupRule {
  port: number;
  protocol: 'tcp' | 'udp' | 'icmp';
  sourceCidr: string;
}

export interface InstanceDetail {
  id: string;
  name: string;
  ami: string;
  instanceType: string;
  state: string;
  containerId: string | null;
  publicIp: string | null;
  privateIp: string | null;
  createdAt: Date;
  securityGroups: string[];
}

function createDockerClient(): Docker {
  const dockerHost = config.docker.host;
  if (dockerHost.startsWith('unix://')) {
    return new Docker({ socketPath: dockerHost.replace('unix://', '') });
  }
  return new Docker({ host: dockerHost });
}

const docker = createDockerClient();

function containerName(userId: string, resourceId: string): string {
  return `ec2-${userId}-${resourceId}`;
}

interface InstanceStats {
  cpuPercent: number;
  memoryMb: number;
  memoryPercent: number;
  networkRx: number;
  networkTx: number;
}

function parseDockerLogs(buf: Buffer): string {
  let result = '';
  let offset = 0;
  while (offset < buf.length) {
    if (offset + 8 > buf.length) break;
    const length = buf.readUInt32BE(offset + 4);
    if (offset + 8 + length > buf.length) break;
    const data = buf.subarray(offset + 8, offset + 8 + length);
    result += data.toString('utf-8');
    offset += 8 + length;
  }
  return result;
}

export async function launchInstance(
  userId: string,
  name: string,
  ami: string,
  instanceType: string,
  securityGroupId?: string,
  elasticIp?: boolean
): Promise<InstanceDetail> {
  const amiConfig = AMI_MAP[ami];
  if (!amiConfig) {
    throw new AppError(`AMI tidak valid: ${ami}. Pilihan: ${Object.keys(AMI_MAP).join(', ')}`, 400);
  }

  const typeConfig = INSTANCE_TYPES[instanceType];
  if (!typeConfig) {
    throw new AppError(`Tipe instans tidak valid: ${instanceType}. Pilihan: ${Object.keys(INSTANCE_TYPES).join(', ')}`, 400);
  }

  const resource = await prisma.awsResource.create({
    data: {
      type: 'ec2',
      name,
      config: { ami, instanceType, securityGroupId, elasticIp },
      status: 'PENDING',
      userId,
    },
  });

  const cName = containerName(userId, resource.id);

  try {
    await docker.pull(amiConfig.image, {});
  } catch {
    logger.warn(`Image ${amiConfig.image} not found locally, will try to create anyway`);
  }

  const container = await (docker.createContainer({
    Image: amiConfig.image,
    Cmd: ['/bin/sleep', 'infinity'],
    name: cName,
    HostConfig: {
      PortBindings: {
        '22/tcp': [{ HostPort: '0' }],
      },
      Memory: typeConfig.memory * 1024 * 1024,
      NanoCpus: Math.max(1, Math.round(typeConfig.cpu * 1e9)),
      Privileged: false,
    },
    Env: [`AMI=${ami}`, `INSTANCE_TYPE=${instanceType}`, `SIMULATED=true`],
  }) as Promise<Docker.Container>);

  await container.start();
  const containerInfo = await container.inspect();

  const hostPort = containerInfo.NetworkSettings?.Ports?.['22/tcp']?.[0]?.HostPort || null;
  const ipAddress = containerInfo.NetworkSettings?.IPAddress || null;

  await prisma.awsResource.update({
    where: { id: resource.id },
    data: {
      status: 'RUNNING',
      config: {
        ami,
        instanceType,
        securityGroupId,
        containerId: container.id,
        hostPort,
        ipAddress,
      },
    },
  });

  logger.info(`EC2 instance launched: ${resource.id} (${name}) by user ${userId}`);

  return {
    id: resource.id,
    name,
    ami,
    instanceType,
    state: 'RUNNING',
    containerId: container.id,
    publicIp: hostPort ? `localhost:${hostPort}` : null,
    privateIp: ipAddress,
    createdAt: resource.createdAt,
    securityGroups: securityGroupId ? [securityGroupId] : [],
  };
}

export async function stopInstance(resourceId: string, userId: string): Promise<void> {
  const resource = await prisma.awsResource.findFirst({
    where: { id: resourceId, userId, type: 'ec2' },
  });
  if (!resource) throw new NotFoundError('Instance tidak ditemukan');

  const containerId = (resource.config as any)?.containerId;
  if (!containerId) throw new AppError('Container ID tidak ditemukan', 500);

  try {
    const container = docker.getContainer(containerId);
    await container.stop({ t: 10 });
  } catch (err: any) {
    if (err.statusCode !== 304) throw err;
  }

  await prisma.awsResource.update({
    where: { id: resourceId },
    data: { status: 'STOPPED' },
  });

  logger.info(`EC2 instance stopped: ${resourceId} by user ${userId}`);
}

export async function startInstance(resourceId: string, userId: string): Promise<void> {
  const resource = await prisma.awsResource.findFirst({
    where: { id: resourceId, userId, type: 'ec2' },
  });
  if (!resource) throw new NotFoundError('Instance tidak ditemukan');

  const containerId = (resource.config as any)?.containerId;
  if (!containerId) throw new AppError('Container ID tidak ditemukan', 500);

  try {
    const container = docker.getContainer(containerId);
    await container.start();
  } catch (err: any) {
    throw new AppError(`Gagal memulai instance: ${err.message}`, 500);
  }

  await prisma.awsResource.update({
    where: { id: resourceId },
    data: { status: 'RUNNING' },
  });

  logger.info(`EC2 instance started: ${resourceId} by user ${userId}`);
}

export async function rebootInstance(resourceId: string, userId: string): Promise<void> {
  const resource = await prisma.awsResource.findFirst({
    where: { id: resourceId, userId, type: 'ec2' },
  });
  if (!resource) throw new NotFoundError('Instance tidak ditemukan');

  const containerId = (resource.config as any)?.containerId;
  if (!containerId) throw new AppError('Container ID tidak ditemukan', 500);

  try {
    const container = docker.getContainer(containerId);
    await container.restart({ t: 5 });
  } catch (err: any) {
    throw new AppError(`Gagal me-reboot instance: ${err.message}`, 500);
  }

  logger.info(`EC2 instance rebooted: ${resourceId} by user ${userId}`);
}

export async function terminateInstance(resourceId: string, userId: string): Promise<void> {
  const resource = await prisma.awsResource.findFirst({
    where: { id: resourceId, userId, type: 'ec2' },
  });
  if (!resource) throw new NotFoundError('Instance tidak ditemukan');

  const containerId = (resource.config as any)?.containerId;
  if (containerId) {
    try {
      const container = docker.getContainer(containerId);
      await container.stop({ t: 5 });
      await container.remove({ force: true });
    } catch (err: any) {
      logger.warn(`Failed to remove container ${containerId}: ${err.message}`);
    }
  }

  await prisma.awsResource.update({
    where: { id: resourceId },
    data: { status: 'TERMINATED', terminatedAt: new Date() },
  });

  logger.info(`EC2 instance terminated: ${resourceId} by user ${userId}`);
}

export async function listInstances(userId: string): Promise<InstanceDetail[]> {
  const resources = await prisma.awsResource.findMany({
    where: { userId, type: 'ec2' },
    orderBy: { createdAt: 'desc' },
  });

  return resources.map((r) => {
    const cfg = r.config as any;
    return {
      id: r.id,
      name: r.name,
      ami: cfg?.ami || '',
      instanceType: cfg?.instanceType || '',
      state: r.status,
      containerId: cfg?.containerId || null,
      publicIp: cfg?.hostPort ? `localhost:${cfg.hostPort}` : null,
      privateIp: cfg?.ipAddress || null,
      createdAt: r.createdAt,
      securityGroups: cfg?.securityGroupId ? [cfg.securityGroupId] : [],
    };
  });
}

export async function getInstance(resourceId: string, userId: string): Promise<InstanceDetail> {
  const resource = await prisma.awsResource.findFirst({
    where: { id: resourceId, userId, type: 'ec2' },
  });
  if (!resource) throw new NotFoundError('Instance tidak ditemukan');

  const cfg = resource.config as any;
  return {
    id: resource.id,
    name: resource.name,
    ami: cfg?.ami || '',
    instanceType: cfg?.instanceType || '',
    state: resource.status,
    containerId: cfg?.containerId || null,
    publicIp: cfg?.hostPort ? `localhost:${cfg.hostPort}` : null,
    privateIp: cfg?.ipAddress || null,
    createdAt: resource.createdAt,
    securityGroups: cfg?.securityGroupId ? [cfg.securityGroupId] : [],
  };
}

export async function getInstanceStats(resourceId: string, userId: string): Promise<InstanceStats> {
  const resource = await prisma.awsResource.findFirst({
    where: { id: resourceId, userId, type: 'ec2' },
  });
  if (!resource) throw new NotFoundError('Instance tidak ditemukan');

  const containerId = (resource.config as any)?.containerId;
  if (!containerId) throw new AppError('Instance tidak berjalan', 400);

  const container = docker.getContainer(containerId);
  let stats: Docker.ContainerStats;
  try {
    stats = await container.stats({ stream: false });
  } catch (err: any) {
    throw new AppError(`Gagal mengambil statistik: ${err.message}`, 500);
  }

  const cpuDelta = stats.cpu_stats.cpu_usage.total_usage - stats.precpu_stats.cpu_usage.total_usage;
  const systemDelta = stats.cpu_stats.system_cpu_usage - stats.precpu_stats.system_cpu_usage;
  const numCpus = stats.cpu_stats.online_cpus || 1;
  const cpuPercent = systemDelta > 0 ? (cpuDelta / systemDelta) * numCpus * 100 : 0;

  const memoryUsage = stats.memory_stats.usage || 0;
  const memoryLimit = stats.memory_stats.limit || 1;
  const cache = stats.memory_stats.stats?.cache || 0;
  const memoryMb = (memoryUsage - cache) / (1024 * 1024);
  const memoryPercent = (memoryUsage / memoryLimit) * 100;

  let networkRx = 0;
  let networkTx = 0;
  if (stats.networks) {
    for (const iface of Object.values(stats.networks)) {
      networkRx += iface.rx_bytes || 0;
      networkTx += iface.tx_bytes || 0;
    }
  }

  return { cpuPercent: Math.round(cpuPercent * 100) / 100, memoryMb: Math.round(memoryMb * 100) / 100, memoryPercent: Math.round(memoryPercent * 100) / 100, networkRx, networkTx };
}

export async function assignElasticIp(resourceId: string, userId: string): Promise<{ publicIp: string }> {
  const resource = await prisma.awsResource.findFirst({
    where: { id: resourceId, userId, type: 'ec2' },
  });
  if (!resource) throw new NotFoundError('Instance tidak ditemukan');

  const containerId = (resource.config as any)?.containerId;
  if (!containerId) throw new AppError('Instance tidak berjalan', 400);

  const container = docker.getContainer(containerId);
  const containerInfo = await container.inspect();
  const hostPort = containerInfo.NetworkSettings?.Ports?.['22/tcp']?.[0]?.HostPort || null;

  if (!hostPort) {
    throw new AppError('Gagal mendapatkan port mapping', 500);
  }

  const publicIp = `localhost:${hostPort}`;

  await prisma.awsResource.update({
    where: { id: resourceId },
    data: {
      config: {
        ...(resource.config as any),
        hostPort,
        elasticIp: publicIp,
      },
    },
  });

  return { publicIp };
}

export async function createSecurityGroup(
  userId: string,
  name: string,
  rules: SecurityGroupRule[]
): Promise<{ id: string; name: string; rules: SecurityGroupRule[] }> {
  const resource = await prisma.awsResource.create({
    data: {
      type: 'security-group',
      name,
      config: { rules } as any,
      status: 'RUNNING',
      userId,
    },
  });

  logger.info(`Security group created: ${resource.id} (${name}) by user ${userId}`);
  return { id: resource.id, name, rules };
}

export async function listSecurityGroups(userId: string): Promise<{ id: string; name: string; rules: SecurityGroupRule[] }[]> {
  const resources = await prisma.awsResource.findMany({
    where: { userId, type: 'security-group' },
    orderBy: { createdAt: 'desc' },
  });

  return resources.map((r) => ({
    id: r.id,
    name: r.name,
    rules: (r.config as any)?.rules || [],
  }));
}

export async function getConsoleOutput(resourceId: string, userId: string): Promise<string> {
  const resource = await prisma.awsResource.findFirst({
    where: { id: resourceId, userId, type: 'ec2' },
  });
  if (!resource) throw new NotFoundError('Instance tidak ditemukan');

  const containerId = (resource.config as any)?.containerId;
  if (!containerId) return '';

  try {
    const container = docker.getContainer(containerId);
    const logBuf = await container.logs({
      stdout: true,
      stderr: true,
      tail: 50,
      follow: false,
    }) as Buffer;

    return parseDockerLogs(logBuf);
  } catch {
    return '';
  }
}

export async function autoTerminateIdle(): Promise<void> {
  const runningInstances = await prisma.awsResource.findMany({
    where: { type: 'ec2', status: 'RUNNING' },
  });

  const now = Date.now();

  for (const inst of runningInstances) {
    const ageHours = (now - inst.createdAt.getTime()) / (1000 * 60 * 60);
    if (ageHours > 1) {
      const containerId = (inst.config as any)?.containerId;
      if (containerId) {
        try {
          const container = docker.getContainer(containerId);
          await container.stop({ t: 5 });
          await container.remove({ force: true });
        } catch (err: any) {
          logger.warn(`Auto-terminate: failed to remove container ${containerId}: ${err.message}`);
        }
      }

      await prisma.awsResource.update({
        where: { id: inst.id },
        data: { status: 'TERMINATED', terminatedAt: new Date() },
      });

      logger.info(`Auto-terminated idle EC2 instance: ${inst.id}`);
    }
  }
}
