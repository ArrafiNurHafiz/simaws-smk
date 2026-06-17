import { prisma } from '../lib/prisma.js';
import { AppError, NotFoundError } from '../utils/errors.js';
import { logger } from '../utils/logger.js';

export interface RouteConfig {
  destination: string;
  target: string;
  targetType: 'igw' | 'nat' | 'local';
}

export interface RouteTableConfig {
  id: string;
  name: string;
  routes: RouteConfig[];
  subnetIds: string[];
}

export interface SubnetConfig {
  id: string;
  name: string;
  cidr: string;
  az: string;
  isPublic: boolean;
}

export interface VpcConfig {
  cidrBlock: string;
  subnets: SubnetConfig[];
  igw: boolean;
  natGateway: boolean;
  routeTables: RouteTableConfig[];
}

export interface SecurityGroupRule {
  port: number;
  protocol: 'tcp' | 'udp' | 'icmp';
  sourceCidr: string;
  description?: string;
}

const CIDR_RE = /^\d{1,3}\.\d{1,3}\.\d{1,3}\.\d{1,3}\/\d{1,2}$/;
const AZS = ['ap-southeast-1a', 'ap-southeast-1b', 'ap-southeast-1c'];

function ipToInt(ip: string): number {
  return ip.split('.').reduce((acc, oct) => (acc << 8) + parseInt(oct, 10), 0) >>> 0;
}

function cidrToRange(cidr: string): { start: number; end: number } {
  const [ip, bits] = cidr.split('/');
  const mask = ~(2 ** (32 - parseInt(bits, 10)) - 1);
  const start = ipToInt(ip) & mask;
  const end = start + (2 ** (32 - parseInt(bits, 10)) - 1);
  return { start, end };
}

function isCidrOverlap(a: string, b: string): boolean {
  const ra = cidrToRange(a);
  const rb = cidrToRange(b);
  return ra.start <= rb.end && rb.start <= ra.end;
}

function isSubnetWithinVpc(subnetCidr: string, vpcCidr: string): boolean {
  const rs = cidrToRange(subnetCidr);
  const rv = cidrToRange(vpcCidr);
  return rs.start >= rv.start && rs.end <= rv.end;
}

function generateId(): string {
  return `vpc-${crypto.randomUUID().substring(0, 8)}`;
}

function ensureVpcConfig(config: any): VpcConfig {
  return {
    cidrBlock: config?.cidrBlock || '10.0.0.0/16',
    subnets: config?.subnets || [],
    igw: config?.igw || false,
    natGateway: config?.natGateway || false,
    routeTables: config?.routeTables || [],
  };
}

export async function createVpc(
  userId: string,
  name: string,
  cidrBlock: string
): Promise<any> {
  if (!CIDR_RE.test(cidrBlock)) {
    throw new AppError('Format CIDR tidak valid. Gunakan format: x.x.x.x/xx', 400);
  }

  const existingVpcs = await prisma.awsResource.findMany({
    where: { userId, type: 'vpc' },
  });

  for (const vpc of existingVpcs) {
    const cfg = ensureVpcConfig(vpc.config);
    if (isCidrOverlap(cfg.cidrBlock, cidrBlock)) {
      throw new AppError(`VPC dengan CIDR ${cidrBlock} overlap dengan VPC ${vpc.name} (${cfg.cidrBlock})`, 400);
    }
  }

  const defaultRtId = `rtb-${crypto.randomUUID().substring(0, 8)}`;
  const defaultSgId = `sg-${crypto.randomUUID().substring(0, 8)}`;

  const config: VpcConfig = {
    cidrBlock,
    subnets: [],
    igw: false,
    natGateway: false,
    routeTables: [
      {
        id: defaultRtId,
        name: `${name}-default-rt`,
        routes: [{ destination: '10.0.0.0/16', target: 'local', targetType: 'local' }],
        subnetIds: [],
      },
    ],
  };

  const resource = await prisma.awsResource.create({
    data: {
      type: 'vpc',
      name,
      config: config as any,
      status: 'RUNNING',
      userId,
    },
  });

  await prisma.awsResource.create({
    data: {
      type: 'vpc-security-group',
      name: `default-${name}`,
      config: {
        vpcId: resource.id,
        description: 'Default security group',
        ingress: [{ port: 22, protocol: 'tcp', sourceCidr: '0.0.0.0/0' }],
        egress: [{ port: -1, protocol: 'tcp', sourceCidr: '0.0.0.0/0' }],
        sgId: defaultSgId,
      } as any,
      status: 'RUNNING',
      userId,
    },
  });

  logger.info(`VPC created: ${resource.id} (${name}) by user ${userId}`);
  return { id: resource.id, name, ...config, defaultRouteTableId: defaultRtId, defaultSecurityGroupId: defaultSgId };
}

export async function listVpcs(userId: string): Promise<any[]> {
  const resources = await prisma.awsResource.findMany({
    where: { userId, type: 'vpc' },
    orderBy: { createdAt: 'desc' },
  });
  return resources.map((r) => {
    const cfg = ensureVpcConfig(r.config);
    return { id: r.id, name: r.name, ...cfg };
  });
}

export async function getVpc(userId: string, vpcId: string): Promise<any> {
  const resource = await prisma.awsResource.findFirst({
    where: { id: vpcId, userId, type: 'vpc' },
  });
  if (!resource) throw new NotFoundError('VPC tidak ditemukan');
  const cfg = ensureVpcConfig(resource.config);
  return { id: resource.id, name: resource.name, ...cfg };
}

export async function deleteVpc(userId: string, vpcId: string): Promise<void> {
  const resource = await prisma.awsResource.findFirst({
    where: { id: vpcId, userId, type: 'vpc' },
  });
  if (!resource) throw new NotFoundError('VPC tidak ditemukan');

  await prisma.awsResource.update({
    where: { id: vpcId },
    data: { status: 'TERMINATED', terminatedAt: new Date() },
  });

  await prisma.awsResource.deleteMany({
    where: { userId, type: 'vpc-security-group', config: { path: ['vpcId'], equals: vpcId } },
  });

  logger.info(`VPC deleted: ${vpcId} by user ${userId}`);
}

export async function createSubnet(
  userId: string,
  vpcId: string,
  name: string,
  cidr: string,
  isPublic: boolean
): Promise<SubnetConfig> {
  const resource = await prisma.awsResource.findFirst({
    where: { id: vpcId, userId, type: 'vpc' },
  });
  if (!resource) throw new NotFoundError('VPC tidak ditemukan');

  const config = ensureVpcConfig(resource.config);

  if (!isSubnetWithinVpc(cidr, config.cidrBlock)) {
    throw new AppError(`Subnet CIDR ${cidr} harus berada dalam rentang VPC CIDR ${config.cidrBlock}`, 400);
  }

  for (const sub of config.subnets) {
    if (isCidrOverlap(sub.cidr, cidr)) {
      throw new AppError(`Subnet CIDR ${cidr} overlap dengan subnet ${sub.name} (${sub.cidr})`, 400);
    }
  }

  const subnet: SubnetConfig = {
    id: `subnet-${crypto.randomUUID().substring(0, 8)}`,
    name,
    cidr,
    az: AZS[config.subnets.length % AZS.length],
    isPublic,
  };

  config.subnets.push(subnet);

  if (isPublic && config.routeTables.length > 0 && config.igw) {
    const mainRt = config.routeTables[0];
    const hasIgwRoute = mainRt.routes.some((r) => r.targetType === 'igw');
    if (!hasIgwRoute) {
      mainRt.routes.push({ destination: '0.0.0.0/0', target: 'igw', targetType: 'igw' });
    }
    if (!mainRt.subnetIds.includes(subnet.id)) {
      mainRt.subnetIds.push(subnet.id);
    }
  }

  await prisma.awsResource.update({
    where: { id: vpcId },
    data: { config: config as any },
  });

  logger.info(`Subnet created: ${subnet.id} (${name}) in VPC ${vpcId}`);
  return subnet;
}

export async function deleteSubnet(userId: string, vpcId: string, subnetId: string): Promise<void> {
  const resource = await prisma.awsResource.findFirst({
    where: { id: vpcId, userId, type: 'vpc' },
  });
  if (!resource) throw new NotFoundError('VPC tidak ditemukan');

  const config = ensureVpcConfig(resource.config);
  const idx = config.subnets.findIndex((s) => s.id === subnetId);
  if (idx === -1) throw new NotFoundError('Subnet tidak ditemukan');

  config.subnets.splice(idx, 1);

  for (const rt of config.routeTables) {
    rt.subnetIds = rt.subnetIds.filter((sid) => sid !== subnetId);
  }

  await prisma.awsResource.update({
    where: { id: vpcId },
    data: { config: config as any },
  });

  logger.info(`Subnet deleted: ${subnetId} from VPC ${vpcId}`);
}

export async function createInternetGateway(userId: string, vpcId: string): Promise<void> {
  const resource = await prisma.awsResource.findFirst({
    where: { id: vpcId, userId, type: 'vpc' },
  });
  if (!resource) throw new NotFoundError('VPC tidak ditemukan');

  const config = ensureVpcConfig(resource.config);
  if (config.igw) {
    throw new AppError('Internet Gateway sudah terpasang pada VPC ini', 400);
  }

  config.igw = true;

  if (config.routeTables.length > 0) {
    const mainRt = config.routeTables[0];
    mainRt.routes.push({ destination: '0.0.0.0/0', target: 'igw', targetType: 'igw' });
  }

  await prisma.awsResource.update({
    where: { id: vpcId },
    data: { config: config as any },
  });

  logger.info(`Internet Gateway created and attached to VPC ${vpcId}`);
}

export async function createRouteTable(
  userId: string,
  vpcId: string,
  name: string,
  routes: RouteConfig[]
): Promise<RouteTableConfig> {
  const resource = await prisma.awsResource.findFirst({
    where: { id: vpcId, userId, type: 'vpc' },
  });
  if (!resource) throw new NotFoundError('VPC tidak ditemukan');

  const config = ensureVpcConfig(resource.config);
  const rt: RouteTableConfig = {
    id: `rtb-${crypto.randomUUID().substring(0, 8)}`,
    name,
    routes,
    subnetIds: [],
  };

  config.routeTables.push(rt);

  await prisma.awsResource.update({
    where: { id: vpcId },
    data: { config: config as any },
  });

  logger.info(`Route table created: ${rt.id} (${name}) in VPC ${vpcId}`);
  return rt;
}

export async function associateRouteTable(
  userId: string,
  vpcId: string,
  routeTableId: string,
  subnetId: string
): Promise<void> {
  const resource = await prisma.awsResource.findFirst({
    where: { id: vpcId, userId, type: 'vpc' },
  });
  if (!resource) throw new NotFoundError('VPC tidak ditemukan');

  const config = ensureVpcConfig(resource.config);
  const rt = config.routeTables.find((r) => r.id === routeTableId);
  if (!rt) throw new NotFoundError('Route table tidak ditemukan');

  const subnet = config.subnets.find((s) => s.id === subnetId);
  if (!subnet) throw new NotFoundError('Subnet tidak ditemukan');

  for (const otherRt of config.routeTables) {
    otherRt.subnetIds = otherRt.subnetIds.filter((sid) => sid !== subnetId);
  }

  if (!rt.subnetIds.includes(subnetId)) {
    rt.subnetIds.push(subnetId);
  }

  await prisma.awsResource.update({
    where: { id: vpcId },
    data: { config: config as any },
  });

  logger.info(`Route table ${routeTableId} associated with subnet ${subnetId}`);
}

export async function createSecurityGroup(
  userId: string,
  vpcId: string,
  name: string,
  description: string
): Promise<any> {
  const vpc = await prisma.awsResource.findFirst({
    where: { id: vpcId, userId, type: 'vpc' },
  });
  if (!vpc) throw new NotFoundError('VPC tidak ditemukan');

  const resource = await prisma.awsResource.create({
    data: {
      type: 'vpc-security-group',
      name,
      config: {
        vpcId,
        description,
        sgId: `sg-${crypto.randomUUID().substring(0, 8)}`,
        ingress: [],
        egress: [],
      } as any,
      status: 'RUNNING',
      userId,
    },
  });

  logger.info(`Security Group created: ${resource.id} (${name}) in VPC ${vpcId}`);
  return {
    id: resource.id,
    name,
    sgId: (resource.config as any).sgId,
    description,
    vpcId,
    ingress: [],
    egress: [],
  };
}

export async function listSecurityGroups(userId: string): Promise<any[]> {
  const resources = await prisma.awsResource.findMany({
    where: { userId, type: 'vpc-security-group' },
    orderBy: { createdAt: 'desc' },
  });
  return resources.map((r) => ({
    id: r.id,
    name: r.name,
    ...(r.config as any),
  }));
}

export async function updateSecurityGroupRules(
  userId: string,
  sgId: string,
  rules: SecurityGroupRule[],
  direction: 'ingress' | 'egress'
): Promise<void> {
  const resource = await prisma.awsResource.findFirst({
    where: { id: sgId, userId, type: 'vpc-security-group' },
  });
  if (!resource) throw new NotFoundError('Security Group tidak ditemukan');

  const config = resource.config as any;
  config[direction] = rules;

  await prisma.awsResource.update({
    where: { id: sgId },
    data: { config },
  });

  logger.info(`Security Group ${sgId} ${direction} rules updated`);
}

export async function getTopology(userId: string, vpcId: string): Promise<any> {
  const resource = await prisma.awsResource.findFirst({
    where: { id: vpcId, userId, type: 'vpc' },
  });
  if (!resource) throw new NotFoundError('VPC tidak ditemukan');

  const config = ensureVpcConfig(resource.config);
  const nodes: { id: string; type: string; label: string }[] = [];
  const edges: { from: string; to: string; label: string }[] = [];

  nodes.push({ id: vpcId, type: 'vpc', label: resource.name });

  for (const subnet of config.subnets) {
    nodes.push({ id: subnet.id, type: 'subnet', label: `${subnet.name} (${subnet.cidr})` });
    edges.push({ from: vpcId, to: subnet.id, label: subnet.az });
  }

  if (config.igw) {
    const igwId = `igw-${vpcId.substring(0, 8)}`;
    nodes.push({ id: igwId, type: 'igw', label: 'Internet Gateway' });
    edges.push({ from: igwId, to: vpcId, label: 'internet' });
  }

  if (config.natGateway) {
    const natId = `nat-${vpcId.substring(0, 8)}`;
    nodes.push({ id: natId, type: 'nat', label: 'NAT Gateway' });
    edges.push({ from: natId, to: vpcId, label: 'nat' });
  }

  for (const rt of config.routeTables) {
    nodes.push({ id: rt.id, type: 'route-table', label: rt.name });
    edges.push({ from: vpcId, to: rt.id, label: 'routes' });
    for (const sid of rt.subnetIds) {
      edges.push({ from: rt.id, to: sid, label: 'associated' });
    }
  }

  return { nodes, edges };
}

export async function checkConnectivity(
  sourceIp: string,
  targetIp: string,
  port: number,
  sgRules: SecurityGroupRule[]
): Promise<{ reachable: boolean; reason: string }> {
  const allowed = sgRules.filter(
    (r) => r.port === port || r.port === -1
  );

  if (allowed.length === 0) {
    return { reachable: false, reason: `Port ${port} tidak diizinkan oleh security group` };
  }

  for (const rule of allowed) {
    if (rule.sourceCidr === '0.0.0.0/0') {
      return { reachable: true, reason: `Port ${port} diizinkan dari semua alamat` };
    }
    const r = cidrToRange(rule.sourceCidr);
    const ip = ipToInt(sourceIp);
    if (ip >= r.start && ip <= r.end) {
      return { reachable: true, reason: `Port ${port} diizinkan dari ${sourceIp}` };
    }
  }

  return { reachable: false, reason: `Source IP ${sourceIp} tidak diizinkan oleh security group` };
}
