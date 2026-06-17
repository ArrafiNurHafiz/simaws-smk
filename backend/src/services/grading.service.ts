import Docker from 'dockerode';
import { prisma } from '../lib/prisma.js';
import { AppError } from '../utils/errors.js';
import { logger } from '../utils/logger.js';

const docker = new Docker({ socketPath: '/var/run/docker.sock' });

interface ValidatorResult {
  passed: boolean;
  message: string;
  details?: string;
}

interface GradingResult {
  passed: boolean;
  score: number;
  feedback: string;
  partialResults: ValidatorResult[];
}

export async function gradeSubmission(
  assignmentId: string,
  userId: string,
  hintUsed: number = 0
): Promise<GradingResult> {
  const assignment = await prisma.assignment.findUnique({
    where: { id: assignmentId },
    include: { validators: true },
  });

  if (!assignment) {
    throw new AppError('Tugas tidak ditemukan', 404);
  }

  const session = await prisma.linuxSession.findFirst({
    where: { userId, status: 'ACTIVE' },
    orderBy: { startedAt: 'desc' },
  });

  if (!session || !session.containerId) {
    throw new AppError('Sesi Linux tidak aktif. Silakan mulai sesi terlebih dahulu', 400);
  }

  const partialResults: ValidatorResult[] = [];
  let passedCount = 0;

  for (const validator of assignment.validators) {
    const result = await runValidator(validator, session.containerId);
    partialResults.push(result);
    if (result.passed) passedCount++;
  }

  const totalValidators = assignment.validators.length;
  const score = totalValidators > 0 ? Math.round((passedCount / totalValidators) * assignment.points) : 0;
  const passed = score >= Math.ceil(assignment.points * 0.7);

  const feedbackLines = partialResults.map((r) => `- ${r.message}`);
  const feedback = passed
    ? `Selamat! Kamu berhasil menyelesaikan tugas "${assignment.title}" dengan skor ${score}/${assignment.points}.\n\n${feedbackLines.join('\n')}`
    : `Tugas "${assignment.title}" belum selesai. Skor: ${score}/${assignment.points}.\n\n${feedbackLines.join('\n')}`;

  const existing = await prisma.submission.findUnique({
    where: { assignmentId_userId: { assignmentId, userId } },
  });

  if (existing) {
    await prisma.submission.update({
      where: { id: existing.id },
      data: {
        attempts: { increment: 1 },
        score: passed ? score : existing.score,
        status: passed ? 'GRADED' : 'SUBMITTED',
        hintUsed: existing.hintUsed + hintUsed,
        gradedAt: passed ? new Date() : undefined,
      },
    });
  } else {
    await prisma.submission.create({
      data: {
        assignmentId,
        userId,
        score: passed ? score : undefined,
        status: passed ? 'GRADED' : 'SUBMITTED',
        attempts: 1,
        hintUsed,
        gradedAt: passed ? new Date() : undefined,
      },
    });
  }

  const moduleId = assignment.moduleId;
  if (moduleId && passed) {
    const moduleAssignments = await prisma.assignment.findMany({
      where: { moduleId },
      include: {
        submissions: { where: { userId, status: 'GRADED' } },
      },
    });

    const allCompleted = moduleAssignments.every((a) => a.submissions.length > 0);

    await prisma.studentProgress.upsert({
      where: { userId_moduleId: { userId, moduleId } },
      update: {
        status: allCompleted ? 'COMPLETED' : 'IN_PROGRESS',
        score: allCompleted ? score : undefined,
        completedAt: allCompleted ? new Date() : undefined,
      },
      create: {
        userId,
        moduleId,
        status: allCompleted ? 'COMPLETED' : 'IN_PROGRESS',
        score: allCompleted ? score : undefined,
        completedAt: allCompleted ? new Date() : undefined,
      },
    });
  }

  await checkBadgeEligibility(userId);

  return { passed, score, feedback, partialResults };
}

async function runValidator(
  validator: {
    id: string;
    type: string;
    targetPath: string;
    expectedValue: string;
    hint1?: string | null;
    hint2?: string | null;
    hint3?: string | null;
  },
  containerId: string
): Promise<ValidatorResult> {
  const { type, targetPath, expectedValue } = validator;

  try {
    switch (type) {
      case 'EQUAL': {
        const { stdout } = await execInContainer(containerId, [
          '/bin/bash',
          '-c',
          `cat "${targetPath}" 2>/dev/null || echo "__FILE_NOT_FOUND__"`,
        ]);
        const content = stdout.trim();
        if (content === '__FILE_NOT_FOUND__') {
          return {
            passed: false,
            message: `File "${targetPath}" belum ditemukan. Pastikan file sudah dibuat di lokasi yang benar.`,
            details: `Expected: ${expectedValue}, Got: file not found`,
          };
        }
        if (content === expectedValue) {
          return { passed: true, message: `Isi file "${targetPath}" sudah sesuai.` };
        }
        return {
          passed: false,
          message: `Isi file "${targetPath}" belum sesuai. Diharapkan: "${expectedValue}", ditemukan: "${content}".`,
          details: `Expected: ${expectedValue}, Got: ${content}`,
        };
      }

      case 'CONTAINS': {
        const { exitCode } = await execInContainer(containerId, [
          '/bin/bash',
          '-c',
          `grep -q "${expectedValue}" "${targetPath}" 2>/dev/null`,
        ]);
        if (exitCode === 0) {
          return { passed: true, message: `File "${targetPath}" mengandung teks yang diharapkan.` };
        }
        return {
          passed: false,
          message: `File "${targetPath}" tidak mengandung teks "${expectedValue}". Pastikan teks tersebut ada di dalam file.`,
        };
      }

      case 'REGEX': {
        const { stdout } = await execInContainer(containerId, [
          '/bin/bash',
          '-c',
          `cat "${targetPath}" 2>/dev/null || echo "__FILE_NOT_FOUND__"`,
        ]);
        const content = stdout.trim();
        if (content === '__FILE_NOT_FOUND__') {
          return {
            passed: false,
            message: `File "${targetPath}" belum ditemukan.`,
          };
        }
        const regex = new RegExp(expectedValue);
        if (regex.test(content)) {
          return { passed: true, message: `Format konten di "${targetPath}" sudah sesuai.` };
        }
        return {
          passed: false,
          message: `Format konten di "${targetPath}" belum sesuai dengan pola yang diharapkan.`,
          details: `Expected pattern: ${expectedValue}`,
        };
      }

      case 'JSON_PATH': {
        const { stdout } = await execInContainer(containerId, [
          '/bin/bash',
          '-c',
          `cat "${targetPath}" 2>/dev/null || echo "__FILE_NOT_FOUND__"`,
        ]);
        const content = stdout.trim();
        if (content === '__FILE_NOT_FOUND__') {
          return {
            passed: false,
            message: `File "${targetPath}" belum ditemukan.`,
          };
        }
        try {
          const parsed = JSON.parse(content);
          const pathParts = expectedValue.split('.').filter(Boolean);
          let current: unknown = parsed;
          for (const part of pathParts) {
            if (current && typeof current === 'object' && part in current) {
              current = (current as Record<string, unknown>)[part];
            } else {
              return {
                passed: false,
                message: `Path "${expectedValue}" tidak ditemukan di file JSON "${targetPath}".`,
              };
            }
          }
          return { passed: true, message: `Struktur JSON di "${targetPath}" sudah sesuai.` };
        } catch {
          return {
            passed: false,
            message: `File "${targetPath}" bukan format JSON yang valid.`,
          };
        }
      }

      case 'STATUS_CODE': {
        const { exitCode } = await execInContainer(containerId, [
          '/bin/bash',
          '-c',
          targetPath,
        ]);
        const expectedCode = parseInt(expectedValue, 10);
        if (exitCode === expectedCode) {
          return { passed: true, message: `Perintah berjalan dengan exit code yang diharapkan (${expectedCode}).` };
        }
        return {
          passed: false,
          message: `Perintah menghasilkan exit code ${exitCode}, diharapkan ${expectedCode}.`,
          details: `Expected: ${expectedCode}, Got: ${exitCode}`,
        };
      }

      default:
        return { passed: false, message: `Tipe validator "${type}" tidak dikenal.` };
    }
  } catch (error) {
    logger.error(`Validator execution error: ${error}`);
    return {
      passed: false,
      message: `Terjadi kesalahan saat menjalankan validator: ${error instanceof Error ? error.message : 'Unknown error'}`,
    };
  }
}

export async function validateFileExists(containerId: string, path: string): Promise<ValidatorResult> {
  const { exitCode } = await execInContainer(containerId, ['/bin/bash', '-c', `test -f "${path}"`]);
  if (exitCode === 0) {
    return { passed: true, message: `File "${path}" sudah ada.` };
  }
  return { passed: false, message: `File "${path}" belum ditemukan.` };
}

export async function validateDirectoryExists(containerId: string, path: string): Promise<ValidatorResult> {
  const { exitCode } = await execInContainer(containerId, ['/bin/bash', '-c', `test -d "${path}"`]);
  if (exitCode === 0) {
    return { passed: true, message: `Folder "${path}" sudah ada.` };
  }
  return { passed: false, message: `Folder "${path}" belum ditemukan.` };
}

export async function validatePermission(
  containerId: string,
  path: string,
  expectedPerm: string
): Promise<ValidatorResult> {
  const { stdout } = await execInContainer(containerId, [
    '/bin/bash',
    '-c',
    `stat -c "%a" "${path}" 2>/dev/null || echo "NOT_FOUND"`,
  ]);
  const actual = stdout.trim();
  if (actual === 'NOT_FOUND') {
    return { passed: false, message: `File "${path}" tidak ditemukan.` };
  }
  if (actual === expectedPerm) {
    return { passed: true, message: `Permission file "${path}" sudah sesuai (${expectedPerm}).` };
  }
  return {
    passed: false,
    message: `Permission file "${path}" adalah ${actual}, diharapkan ${expectedPerm}. Gunakan perintah chmod untuk mengubahnya.`,
  };
}

export async function validateFileContent(
  containerId: string,
  path: string,
  expected: string
): Promise<ValidatorResult> {
  const { exitCode } = await execInContainer(containerId, [
    '/bin/bash',
    '-c',
    `grep -q "${expected}" "${path}" 2>/dev/null`,
  ]);
  if (exitCode === 0) {
    return { passed: true, message: `Teks yang diharapkan ditemukan di "${path}".` };
  }
  return { passed: false, message: `Teks "${expected}" tidak ditemukan di "${path}".` };
}

export async function validateScriptOutput(
  containerId: string,
  scriptPath: string,
  args: string,
  expectedOutput: string
): Promise<ValidatorResult> {
  const { stdout } = await execInContainer(containerId, [
    '/bin/bash',
    '-c',
    `"${scriptPath}" ${args} 2>/dev/null || echo "__SCRIPT_ERROR__"`,
  ]);
  const output = stdout.trim();
  if (output === '__SCRIPT_ERROR__') {
    return { passed: false, message: `Script "${scriptPath}" gagal dijalankan.` };
  }
  if (output === expectedOutput) {
    return { passed: true, message: `Output script sesuai dengan yang diharapkan.` };
  }
  return {
    passed: false,
    message: `Output script tidak sesuai. Diharapkan: "${expectedOutput}", output: "${output}".`,
  };
}

export async function validateStructure(
  containerId: string,
  paths: string[]
): Promise<ValidatorResult> {
  for (const p of paths) {
    const { exitCode } = await execInContainer(containerId, [
      '/bin/bash',
      '-c',
      `test -d "${p}" || test -f "${p}"`,
    ]);
    if (exitCode !== 0) {
      return { passed: false, message: `Path "${p}" belum ditemukan. Pastikan struktur folder sudah benar.` };
    }
  }
  return { passed: true, message: `Semua struktur folder sudah lengkap.` };
}

export async function validateProcessNotRunning(
  containerId: string,
  processName: string
): Promise<ValidatorResult> {
  const { exitCode } = await execInContainer(containerId, [
    '/bin/bash',
    '-c',
    `pgrep "${processName}" 2>/dev/null`,
  ]);
  if (exitCode !== 0) {
    return { passed: true, message: `Proses "${processName}" sudah tidak berjalan.` };
  }
  return { passed: false, message: `Proses "${processName}" masih berjalan. Hentikan dengan perintah yang sesuai.` };
}

async function execInContainer(
  containerId: string,
  cmd: string[]
): Promise<{ stdout: string; stderr: string; exitCode: number }> {
  const container = docker.getContainer(containerId);
  const exec = await container.exec({
    Cmd: cmd,
    AttachStdout: true,
    AttachStderr: true,
  });

  const stream = await exec.start({ Detach: false, Tty: false });
  let stdout = '';
  let stderr = '';

  await new Promise<void>((resolve, reject) => {
    stream.on('data', (chunk: Buffer) => {
      let offset = 0;
      while (offset < chunk.length) {
        const type = chunk[offset];
        const payloadLen = chunk.readUInt32BE(offset + 4);
        offset += 8;
        if (payloadLen > 0 && offset + payloadLen <= chunk.length) {
          const payload = chunk.toString('utf8', offset, offset + payloadLen);
          if (type === 1) stdout += payload;
          else if (type === 2) stderr += payload;
        }
        offset += payloadLen;
      }
    });
    stream.on('end', resolve);
    stream.on('error', reject);
  });

  const inspect = await exec.inspect();
  return { stdout, stderr, exitCode: inspect.ExitCode ?? -1 };
}

async function checkBadgeEligibility(userId: string): Promise<void> {
  const [bucketCount, ec2Count, submissions, achievements] = await Promise.all([
    prisma.awsResource.count({
      where: { userId, type: 's3-bucket' },
    }),
    prisma.awsResource.count({
      where: { userId, type: { startsWith: 'ec2-' } },
    }),
    prisma.submission.findMany({
      where: { userId },
      orderBy: { submittedAt: 'desc' },
    }),
    prisma.achievement.findMany({
      where: { userId },
    }),
  ]);

  const existingBadges = new Set(achievements.map((a) => a.badgeCode));

  const badgesToAward: string[] = [];

  if (bucketCount >= 10 && !existingBadges.has('bucket-master')) {
    badgesToAward.push('bucket-master');
  }

  if (ec2Count >= 5 && !existingBadges.has('instance-hero')) {
    badgesToAward.push('instance-hero');
  }

  const noHintSubmissions = submissions.filter((s) => s.hintUsed === 0 && s.score !== null && s.score >= 80);
  if (noHintSubmissions.length >= 3 && !existingBadges.has('no-hint-hero')) {
    badgesToAward.push('no-hint-hero');
  }

  const persistentSubmissions = submissions.filter((s) => s.attempts > 5);
  if (persistentSubmissions.length >= 1 && !existingBadges.has('persistent')) {
    badgesToAward.push('persistent');
  }

  const fastSubmissions = submissions.filter((s) => {
    if (!s.gradedAt) return false;
    const diffMs = s.gradedAt.getTime() - s.submittedAt.getTime();
    return diffMs < 2 * 60 * 1000;
  });
  if (fastSubmissions.length >= 1 && !existingBadges.has('speed-runner')) {
    badgesToAward.push('speed-runner');
  }

  for (const badgeCode of badgesToAward) {
    await prisma.achievement.create({
      data: { userId, badgeCode },
    });

    const badgeLabels: Record<string, string> = {
      'bucket-master': 'Bucket Master',
      'instance-hero': 'Instance Hero',
      'no-hint-hero': 'No Hint Hero',
      'speed-runner': 'Speed Runner',
      persistent: 'Persistent',
    };

    await prisma.notification.create({
      data: {
        userId,
        title: 'Badge Baru!',
        message: `Selamat! Kamu mendapatkan badge "${badgeLabels[badgeCode] || badgeCode}"!`,
      },
    });

    logger.info(`Badge "${badgeCode}" awarded to user ${userId}`);
  }
}
