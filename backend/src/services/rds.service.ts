import Docker from 'dockerode';
import { prisma } from '../lib/prisma.js';
import { config } from '../config.js';
import { AppError, NotFoundError } from '../utils/errors.js';
import { logger } from '../utils/logger.js';
import { execSync } from 'child_process';
import * as fs from 'fs';
import * as path from 'path';
import * as os from 'os';

const DB_ENGINES: Record<string, { image: string; env: Record<string, string>; port: number }> = {
  'mysql-8': { image: 'mysql:8.0', env: { MYSQL_ROOT_PASSWORD: 'rds_password', MYSQL_DATABASE: 'simaws' }, port: 3306 },
  'postgres-15': { image: 'postgres:15-alpine', env: { POSTGRES_PASSWORD: 'rds_password', POSTGRES_DB: 'simaws' }, port: 5432 },
  'mariadb-10': { image: 'mariadb:10.11', env: { MYSQL_ROOT_PASSWORD: 'rds_password', MYSQL_DATABASE: 'simaws' }, port: 3306 },
};

const INSTANCE_CLASSES: Record<string, { cpu: number; memory: number }> = {
  'db.t2.micro': { cpu: 0.25, memory: 256 },
  'db.t2.small': { cpu: 0.5, memory: 512 },
  'db.t2.medium': { cpu: 1, memory: 1024 },
};

function createDockerClient(): Docker {
  const dockerHost = config.docker.host;
  if (dockerHost.startsWith('unix://')) {
    return new Docker({ socketPath: dockerHost.replace('unix://', '') });
  }
  return new Docker({ host: dockerHost });
}

const docker = createDockerClient();

function containerName(userId: string, resourceId: string): string {
  return `rds-${userId}-${resourceId}`;
}

export async function createInstance(
  userId: string,
  name: string,
  engine: string,
  instanceClass: string,
  storage: number
): Promise<any> {
  const engineConfig = DB_ENGINES[engine];
  if (!engineConfig) {
    throw new AppError(`Engine tidak valid: ${engine}. Pilihan: ${Object.keys(DB_ENGINES).join(', ')}`, 400);
  }

  const classConfig = INSTANCE_CLASSES[instanceClass];
  if (!classConfig) {
    throw new AppError(`Instance class tidak valid: ${instanceClass}. Pilihan: ${Object.keys(INSTANCE_CLASSES).join(', ')}`, 400);
  }

  if (storage < 20 || storage > 100) {
    throw new AppError('Storage harus antara 20-100 GB', 400);
  }

  const resource = await prisma.awsResource.create({
    data: {
      type: 'rds',
      name,
      config: { engine, instanceClass, storage } as any,
      status: 'PENDING',
      userId,
    },
  });

  const cName = containerName(userId, resource.id);

  try {
    await docker.pull(engineConfig.image, {});
  } catch {
    logger.warn(`Image ${engineConfig.image} not found locally, will try to create anyway`);
  }

  const envVars = Object.entries(engineConfig.env).map(([k, v]) => `${k}=${v}`);
  envVars.push(`SIMULATED=true`);
  envVars.push(`DB_ENGINE=${engine}`);

  const container = await docker.createContainer({
    Image: engineConfig.image,
    name: cName,
    HostConfig: {
      PortBindings: {
        [`${engineConfig.port}/tcp`]: [{ HostPort: '0' }],
      },
      Memory: classConfig.memory * 1024 * 1024,
      NanoCpus: Math.max(1, Math.round(classConfig.cpu * 1e9)),
    },
    Env: envVars,
    Healthcheck: engine === 'postgres-15'
      ? { Test: ['CMD-SHELL', 'pg_isready -U postgres'], Interval: 5000000000, Retries: 5 }
      : { Test: ['CMD-SHELL', 'mysqladmin ping -uroot -prds_password'], Interval: 5000000000, Retries: 5 },
  });

  await container.start();

  let containerInfo = await container.inspect();
  const hostPort = containerInfo.NetworkSettings?.Ports?.[`${engineConfig.port}/tcp`]?.[0]?.HostPort || '';
  const ipAddress = containerInfo.NetworkSettings?.IPAddress || '';

  const connectionDetails = {
    host: 'localhost',
    port: parseInt(hostPort, 10),
    username: engine.startsWith('postgres') ? 'postgres' : 'root',
    password: 'rds_password',
    database: 'simaws',
    engine,
    containerId: container.id,
  };

  await prisma.awsResource.update({
    where: { id: resource.id },
    data: {
      status: 'RUNNING',
      config: {
        instanceClass,
        storage,
        ...connectionDetails,
      } as any,
    },
  });

  logger.info(`RDS instance created: ${resource.id} (${name}) by user ${userId}`);

  return {
    id: resource.id,
    name,
    instanceClass,
    storage,
    status: 'RUNNING',
    ...connectionDetails,
    createdAt: resource.createdAt,
  };
}

export async function startInstance(resourceId: string, userId: string): Promise<void> {
  const resource = await prisma.awsResource.findFirst({
    where: { id: resourceId, userId, type: 'rds' },
  });
  if (!resource) throw new NotFoundError('Instance RDS tidak ditemukan');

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
}

export async function stopInstance(resourceId: string, userId: string): Promise<void> {
  const resource = await prisma.awsResource.findFirst({
    where: { id: resourceId, userId, type: 'rds' },
  });
  if (!resource) throw new NotFoundError('Instance RDS tidak ditemukan');

  const containerId = (resource.config as any)?.containerId;
  if (!containerId) throw new AppError('Container ID tidak ditemukan', 500);

  try {
    const container = docker.getContainer(containerId);
    await container.stop({ t: 10 });
  } catch (err: any) {
    if (err.statusCode !== 304) throw new AppError(`Gagal menghentikan instance: ${err.message}`, 500);
  }

  await prisma.awsResource.update({
    where: { id: resourceId },
    data: { status: 'STOPPED' },
  });
}

export async function terminateInstance(resourceId: string, userId: string): Promise<void> {
  const resource = await prisma.awsResource.findFirst({
    where: { id: resourceId, userId, type: 'rds' },
  });
  if (!resource) throw new NotFoundError('Instance RDS tidak ditemukan');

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
}

export async function listInstances(userId: string): Promise<any[]> {
  const resources = await prisma.awsResource.findMany({
    where: { userId, type: 'rds' },
    orderBy: { createdAt: 'desc' },
  });

  return resources.map((r) => {
    const cfg = r.config as any;
    return {
      id: r.id,
      name: r.name,
      engine: cfg?.engine || '',
      instanceClass: cfg?.instanceClass || '',
      storage: cfg?.storage || 20,
      status: r.status,
      host: cfg?.host || 'localhost',
      port: cfg?.port || 0,
      username: cfg?.username || '',
      database: cfg?.database || '',
      createdAt: r.createdAt,
    };
  });
}

export async function getInstance(resourceId: string, userId: string): Promise<any> {
  const resource = await prisma.awsResource.findFirst({
    where: { id: resourceId, userId, type: 'rds' },
  });
  if (!resource) throw new NotFoundError('Instance RDS tidak ditemukan');

  const cfg = resource.config as any;
  const connString = cfg?.engine === 'postgres-15'
    ? `postgresql://${cfg.username}:${cfg.password}@${cfg.host}:${cfg.port}/${cfg.database}`
    : `mysql://${cfg.username}:${cfg.password}@${cfg.host}:${cfg.port}/${cfg.database}`;

  return {
    id: resource.id,
    name: resource.name,
    engine: cfg?.engine || '',
    instanceClass: cfg?.instanceClass || '',
    storage: cfg?.storage || 20,
    status: resource.status,
    host: cfg?.host || 'localhost',
    port: cfg?.port || 0,
    username: cfg?.username || '',
    password: cfg?.password || '',
    database: cfg?.database || '',
    connectionString: connString,
    createdAt: resource.createdAt,
  };
}

export async function createSnapshot(resourceId: string, userId: string): Promise<any> {
  const resource = await prisma.awsResource.findFirst({
    where: { id: resourceId, userId, type: 'rds' },
  });
  if (!resource) throw new NotFoundError('Instance RDS tidak ditemukan');

  const containerId = (resource.config as any)?.containerId;
  if (!containerId) throw new AppError('Instance tidak berjalan', 400);

  const container = docker.getContainer(containerId);
  const snapshotId = `snap-${crypto.randomUUID().substring(0, 8)}`;

  const commitResult = await container.commit({
    repo: `simaws-rds-snapshot-${snapshotId}`,
    tag: 'latest',
  });

  const config = resource.config as any;
  const snapshots = config.snapshots || [];
  snapshots.push({
    id: snapshotId,
    imageId: commitResult.id,
    createdAt: new Date().toISOString(),
  });

  await prisma.awsResource.update({
    where: { id: resourceId },
    data: { config: { ...config, snapshots } },
  });

  return { snapshotId, imageId: commitResult.id, createdAt: new Date().toISOString() };
}

export async function restoreFromSnapshot(
  resourceId: string,
  userId: string,
  snapshotId: string
): Promise<any> {
  const resource = await prisma.awsResource.findFirst({
    where: { id: resourceId, userId, type: 'rds' },
  });
  if (!resource) throw new NotFoundError('Instance RDS tidak ditemukan');

  const config = resource.config as any;
  const snapshots = config.snapshots || [];
  const snapshot = snapshots.find((s: any) => s.id === snapshotId);
  if (!snapshot) throw new NotFoundError('Snapshot tidak ditemukan');

  const cName = `rds-restore-${userId}-${resourceId}-${snapshotId}`;

  const container = await docker.createContainer({
    Image: snapshot.imageId,
    name: cName,
    HostConfig: {
      PortBindings: {
        [`${config.engine === 'postgres-15' ? 5432 : 3306}/tcp`]: [{ HostPort: '0' }],
      },
    },
  });

  await container.start();

  const restoredResource = await prisma.awsResource.create({
    data: {
      type: 'rds',
      name: `${resource.name}-restored-${snapshotId}`,
      config: {
        ...config,
        containerId: container.id,
        restoredFrom: snapshotId,
        isRestore: true,
      } as any,
      status: 'RUNNING',
      userId,
    },
  });

  return {
    id: restoredResource.id,
    name: restoredResource.name,
    status: 'RUNNING',
    restoredFromSnapshot: snapshotId,
  };
}

export async function executeQuery(
  resourceId: string,
  userId: string,
  query: string
): Promise<any[]> {
  const resource = await prisma.awsResource.findFirst({
    where: { id: resourceId, userId, type: 'rds' },
  });
  if (!resource) throw new NotFoundError('Instance RDS tidak ditemukan');

  const config = resource.config as any;
  const containerId = config?.containerId;
  if (!containerId) throw new AppError('Instance tidak berjalan', 400);

  const engine = config?.engine || 'mysql-8';
  const tmpFile = path.join(os.tmpdir(), `rds-query-${resourceId}-${Date.now()}.sql`);
  const outFile = path.join(os.tmpdir(), `rds-out-${resourceId}-${Date.now()}.json`);

  try {
    fs.writeFileSync(tmpFile, query);

    let cmd: string;
    if (engine === 'postgres-15') {
      cmd = `docker exec ${containerId} psql -U postgres -d simaws -c "${query.replace(/"/g, '\\"')}" --json 2>/dev/null`;
    } else {
      cmd = `docker exec ${containerId} mysql -uroot -prds_password simaws -e "${query.replace(/"/g, '\\"')}" --json 2>/dev/null || docker exec ${containerId} mysql -uroot -prds_password simaws -e "${query.replace(/"/g, '\\"')}" -B 2>/dev/null`;
    }

    const output = execSync(cmd, { timeout: 30000, encoding: 'utf-8' });
    const lines = output.split('\n').filter((l) => l.trim());

    if (lines.length === 0) {
      return [{ result: 'Query executed successfully (no rows returned)' }];
    }

    try {
      return JSON.parse(lines.join('\n'));
    } catch {
      const headers = lines[0]?.split('\t') || [];
      const rows = lines.slice(1).filter((l) => l.trim()).map((line) => {
        const vals = line.split('\t');
        const row: Record<string, string> = {};
        headers.forEach((h, i) => { row[h.trim()] = vals[i]?.trim() || ''; });
        return row;
      });
      return rows;
    }
  } finally {
    try { fs.unlinkSync(tmpFile); } catch {}
    try { fs.unlinkSync(outFile); } catch {}
  }
}

export async function getMetrics(resourceId: string, userId: string): Promise<any> {
  const resource = await prisma.awsResource.findFirst({
    where: { id: resourceId, userId, type: 'rds' },
  });
  if (!resource) throw new NotFoundError('Instance RDS tidak ditemukan');

  const containerId = (resource.config as any)?.containerId;
  if (!containerId) {
    return { connections: 0, cpuPercent: 0, memoryMb: 0, status: resource.status };
  }

  try {
    const container = docker.getContainer(containerId);
    const stats = await container.stats({ stream: false });

    const cpuDelta = stats.cpu_stats.cpu_usage.total_usage - stats.precpu_stats.cpu_usage.total_usage;
    const systemDelta = (stats.cpu_stats.system_cpu_usage || 0) - (stats.precpu_stats.system_cpu_usage || 0);
    const numCpus = stats.cpu_stats.online_cpus || 1;
    const cpuPercent = systemDelta > 0 ? (cpuDelta / systemDelta) * numCpus * 100 : 0;

    const memoryUsage = stats.memory_stats.usage || 0;
    const memoryLimit = stats.memory_stats.limit || 1;
    const memoryMb = memoryUsage / (1024 * 1024);

    let connections = 0;
    try {
      const engine = (resource.config as any)?.engine || 'mysql-8';
      if (engine === 'postgres-15') {
        const out = execSync(`docker exec ${containerId} psql -U postgres -c "SELECT count(*) FROM pg_stat_activity;" -t 2>/dev/null`, { timeout: 5000, encoding: 'utf-8' });
        connections = parseInt(out.trim(), 10) || 0;
      } else {
        const out = execSync(`docker exec ${containerId} mysql -uroot -prds_password -e "SHOW STATUS LIKE 'Threads_connected';" -B 2>/dev/null`, { timeout: 5000, encoding: 'utf-8' });
        const val = out.split('\n')[1]?.split('\t')[1];
        connections = parseInt(val || '0', 10);
      }
    } catch {
      connections = 0;
    }

    return {
      connections,
      cpuPercent: Math.round(cpuPercent * 100) / 100,
      memoryMb: Math.round(memoryMb * 100) / 100,
      status: resource.status,
    };
  } catch {
    return { connections: 0, cpuPercent: 0, memoryMb: 0, status: resource.status };
  }
}
