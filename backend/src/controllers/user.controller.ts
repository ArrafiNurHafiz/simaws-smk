import { Request, Response, NextFunction } from 'express';
import { z } from 'zod';
import bcrypt from 'bcryptjs';
import crypto from 'crypto';
import { prisma } from '../lib/prisma.js';
import { Prisma } from '@prisma/client';
import { AppError, NotFoundError, ValidationError } from '../utils/errors.js';
import { logger } from '../utils/logger.js';

const createUserSchema = z.object({
  name: z.string().min(3, 'Nama minimal 3 karakter').max(100, 'Nama maksimal 100 karakter'),
  email: z.string().email('Format email tidak valid'),
  password: z.string().min(8, 'Password minimal 8 karakter').max(100),
  role: z.enum(['SUPERADMIN', 'GURU', 'SISWA']),
});

const updateUserSchema = z.object({
  name: z.string().min(3).max(100).optional(),
  email: z.string().email('Format email tidak valid').optional(),
  isActive: z.boolean().optional(),
  status: z.enum(["ACTIVE", "INACTIVE"]).optional(),
}).refine((data) => {
  if (data.status) {
    data.isActive = data.status === "ACTIVE";
  }
  return true;
});

const updateProfileSchema = z.object({
  name: z.string().min(3).max(100).optional(),
  avatar: z.string().url('Format URL tidak valid').nullable().optional(),
});

const importRowSchema = z.object({
  name: z.string().min(3, 'Nama minimal 3 karakter'),
  email: z.string().email('Format email tidak valid'),
  password: z.string().min(8, 'Password minimal 8 karakter'),
  role: z.enum(['SUPERADMIN', 'GURU', 'SISWA']).default('SISWA'),
});

interface PaginationQuery {
  page: number;
  limit: number;
  skip: number;
}

function parsePagination(query: Record<string, unknown>): PaginationQuery {
  const page = Math.max(1, parseInt(query.page as string, 10) || 1);
  const limit = Math.min(100, Math.max(1, parseInt(query.limit as string, 10) || 10));
  return { page, limit, skip: (page - 1) * limit };
}

export async function listUsers(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const { role, isActive, search } = req.query;
    const { page, limit, skip } = parsePagination(req.query as Record<string, unknown>);

    const where: Prisma.UserWhereInput = {};

    if (role && typeof role === 'string' && ['SUPERADMIN', 'GURU', 'SISWA'].includes(role)) {
      where.role = role as 'SUPERADMIN' | 'GURU' | 'SISWA';
    }
    if (isActive !== undefined) {
      where.isActive = isActive === 'true';
    }
    if (search && typeof search === 'string') {
      where.OR = [
        { name: { contains: search, mode: 'insensitive' } },
        { email: { contains: search, mode: 'insensitive' } },
      ];
    }

    const [users, total] = await Promise.all([
      prisma.user.findMany({
        where,
        select: {
          id: true,
          name: true,
          email: true,
          role: true,
          avatar: true,
          isActive: true,
          createdAt: true,
          _count: { select: { submissions: true, memberships: true } },
        },
        skip,
        take: limit,
        orderBy: { createdAt: 'desc' },
      }),
      prisma.user.count({ where }),
    ]);

    res.json({
      success: true,
      data: {
        users,
        total,
        page,
        totalPages: Math.ceil(total / limit),
      },
    });
  } catch (error) {
    next(error);
  }
}

export async function getUser(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const user = await prisma.user.findUnique({
      where: { id: req.params.id },
      select: {
        id: true,
        name: true,
        email: true,
        role: true,
        avatar: true,
        isActive: true,
        createdAt: true,
        _count: {
          select: {
            submissions: true,
            sessions: true,
            achievements: true,
            memberships: true,
          },
        },
      },
    });

    if (!user) {
      throw new NotFoundError('User tidak ditemukan');
    }

    res.json({ success: true, data: user });
  } catch (error) {
    next(error);
  }
}

export async function createUser(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const parsed = createUserSchema.safeParse(req.body);
    if (!parsed.success) {
      const errors: Record<string, string[]> = {};
      for (const issue of parsed.error.issues) {
        const path = issue.path.join('.');
        if (!errors[path]) errors[path] = [];
        errors[path].push(issue.message);
      }
      throw new ValidationError(errors);
    }

    const { name, email, password, role } = parsed.data;

    const existing = await prisma.user.findUnique({ where: { email } });
    if (existing) {
      throw new AppError('Email sudah terdaftar', 409);
    }

    const hashedPassword = await bcrypt.hash(password, 12);
    const user = await prisma.user.create({
      data: { name, email, password: hashedPassword, role },
      select: { id: true, name: true, email: true, role: true, avatar: true, isActive: true, createdAt: true },
    });

    logger.info(`User created by admin: ${user.email}`);
    res.status(201).json({ success: true, message: 'User berhasil dibuat', data: user });
  } catch (error) {
    next(error);
  }
}

export async function updateUser(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const parsed = updateUserSchema.safeParse(req.body);
    if (!parsed.success) {
      const errors: Record<string, string[]> = {};
      for (const issue of parsed.error.issues) {
        const path = issue.path.join('.');
        if (!errors[path]) errors[path] = [];
        errors[path].push(issue.message);
      }
      throw new ValidationError(errors);
    }

    const existing = await prisma.user.findUnique({ where: { id: req.params.id } });
    if (!existing) {
      throw new NotFoundError('User tidak ditemukan');
    }

    if (parsed.data.email && parsed.data.email !== existing.email) {
      const emailTaken = await prisma.user.findUnique({ where: { email: parsed.data.email } });
      if (emailTaken) {
        throw new AppError('Email sudah digunakan', 409);
      }
    }

    const user = await prisma.user.update({
      where: { id: req.params.id },
      data: parsed.data,
      select: { id: true, name: true, email: true, role: true, avatar: true, isActive: true, createdAt: true },
    });

    res.json({ success: true, message: 'User berhasil diperbarui', data: user });
  } catch (error) {
    next(error);
  }
}

export async function deleteUser(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const existing = await prisma.user.findUnique({ where: { id: req.params.id } });
    if (!existing) {
      throw new NotFoundError('User tidak ditemukan');
    }

    if (existing.role === 'SUPERADMIN') {
      throw new AppError('Tidak dapat menghapus user SUPERADMIN', 403);
    }

    await prisma.user.update({
      where: { id: req.params.id },
      data: { isActive: false },
    });

    logger.info(`User soft-deleted: ${existing.email}`);
    res.json({ success: true, message: 'User berhasil dinonaktifkan' });
  } catch (error) {
    next(error);
  }
}

export async function resetPassword(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const existing = await prisma.user.findUnique({ where: { id: req.params.id } });
    if (!existing) {
      throw new NotFoundError('User tidak ditemukan');
    }

    const newPassword = crypto.randomBytes(6).toString('base64url').slice(0, 12);
    const hashedPassword = await bcrypt.hash(newPassword, 12);

    await prisma.user.update({
      where: { id: req.params.id },
      data: { password: hashedPassword },
    });

    logger.info(`Password reset for user: ${existing.email}`);
    res.json({
      success: true,
      message: 'Password berhasil direset',
      data: { newPassword },
    });
  } catch (error) {
    next(error);
  }
}

export async function importCsv(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    if (!req.file || !req.file.buffer) {
      throw new AppError('File CSV tidak ditemukan', 400);
    }

    const Papa = await import('papaparse');
    const csvText = req.file.buffer.toString('utf-8');
    const { data: rows, errors: parseErrors } = Papa.parse(csvText, {
      header: true,
      skipEmptyLines: true,
      dynamicTyping: false,
    });

    if (parseErrors.length > 0) {
      throw new AppError('Format CSV tidak valid: ' + parseErrors[0].message, 400);
    }

    const created: Record<string, unknown>[] = [];
    const failed: { row: number; errors: string[] }[] = [];

    for (let i = 0; i < rows.length; i++) {
      const row = rows[i] as Record<string, string>;
      const rowNum = i + 2;

      const parsed = importRowSchema.safeParse({
        name: row.name?.trim(),
        email: row.email?.trim().toLowerCase(),
        password: row.password?.trim(),
        role: row.role?.trim().toUpperCase(),
      });

      if (!parsed.success) {
        failed.push({
          row: rowNum,
          errors: parsed.error.issues.map((iss) => `${iss.path.join('.')}: ${iss.message}`),
        });
        continue;
      }

      const { name, email, password, role } = parsed.data;

      const existing = await prisma.user.findUnique({ where: { email } });
      if (existing) {
        failed.push({ row: rowNum, errors: [`Email ${email} sudah terdaftar`] });
        continue;
      }

      try {
        const hashedPassword = await bcrypt.hash(password, 12);
        const user = await prisma.user.create({
          data: { name, email, password: hashedPassword, role },
          select: { id: true, name: true, email: true, role: true },
        });
        created.push(user);
      } catch (err) {
        const message = err instanceof Error ? err.message : 'Unknown error';
        failed.push({ row: rowNum, errors: [message] });
      }
    }

    logger.info(`CSV import: ${created.length} created, ${failed.length} failed`);
    res.status(created.length > 0 ? 201 : 400).json({
      success: created.length > 0,
      message: `Berhasil import ${created.length} user, ${failed.length} gagal`,
      data: { created, failed, total: rows.length },
    });
  } catch (error) {
    next(error);
  }
}

export async function exportExcel(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const ExcelJS = await import('exceljs');

    const users = await prisma.user.findMany({
      select: {
        name: true,
        email: true,
        role: true,
        isActive: true,
        createdAt: true,
      },
      orderBy: { createdAt: 'desc' },
    });

    const workbook = new ExcelJS.Workbook();
    const sheet = workbook.addWorksheet('Users');

    sheet.columns = [
      { header: 'Nama', key: 'name', width: 30 },
      { header: 'Email', key: 'email', width: 35 },
      { header: 'Role', key: 'role', width: 15 },
      { header: 'Status', key: 'isActive', width: 12 },
      { header: 'Tanggal Dibuat', key: 'createdAt', width: 20 },
    ];

    sheet.getRow(1).font = { bold: true };

    users.forEach((user) => {
      sheet.addRow({
        name: user.name,
        email: user.email,
        role: user.role,
        isActive: user.isActive ? 'Aktif' : 'Nonaktif',
        createdAt: user.createdAt.toISOString().split('T')[0],
      });
    });

    res.setHeader('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
    res.setHeader('Content-Disposition', `attachment; filename=users-${Date.now()}.xlsx`);

    await workbook.xlsx.write(res);
    res.end();
  } catch (error) {
    next(error);
  }
}

export async function getProfile(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const userId = req.user!.userId;

    const user = await prisma.user.findUnique({
      where: { id: userId },
      select: {
        id: true,
        name: true,
        email: true,
        role: true,
        avatar: true,
        isActive: true,
        createdAt: true,
        _count: {
          select: {
            submissions: true,
            achievements: true,
            sessions: { where: { status: 'ACTIVE' } },
          },
        },
      },
    });

    if (!user) {
      throw new NotFoundError('User tidak ditemukan');
    }

    const progressCounts = await prisma.studentProgress.groupBy({
      by: ['status'],
      where: { userId },
      _count: true,
    });

    const modulesCompleted = progressCounts.find((p) => p.status === 'COMPLETED')?._count ?? 0;
    const modulesInProgress = progressCounts.find((p) => p.status === 'IN_PROGRESS')?._count ?? 0;

    const achievements = await prisma.achievement.findMany({
      where: { userId },
      select: { badgeCode: true, earnedAt: true },
      orderBy: { earnedAt: 'desc' },
    });

    res.json({
      success: true,
      data: {
        ...user,
        stats: {
          modulesCompleted,
          modulesInProgress,
          totalSubmissions: user._count.submissions,
          activeSessions: user._count.sessions,
          totalAchievements: user._count.achievements,
        },
        achievements,
      },
    });
  } catch (error) {
    next(error);
  }
}

export async function updateProfile(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const parsed = updateProfileSchema.safeParse(req.body);
    if (!parsed.success) {
      const errors: Record<string, string[]> = {};
      for (const issue of parsed.error.issues) {
        const path = issue.path.join('.');
        if (!errors[path]) errors[path] = [];
        errors[path].push(issue.message);
      }
      throw new ValidationError(errors);
    }

    const user = await prisma.user.update({
      where: { id: req.user!.userId },
      data: parsed.data,
      select: { id: true, name: true, email: true, role: true, avatar: true },
    });

    res.json({ success: true, message: 'Profil berhasil diperbarui', data: user });
  } catch (error) {
    next(error);
  }
}

export async function getStudentStats(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const { id } = req.params;

    const student = await prisma.user.findUnique({
      where: { id },
      select: { id: true, name: true, email: true, role: true },
    });

    if (!student) {
      throw new NotFoundError('Siswa tidak ditemukan');
    }

    if (student.role !== 'SISWA') {
      throw new AppError('User bukan seorang siswa', 400);
    }

    const [progress, submissions, pasteAttempts, activeSessions] = await Promise.all([
      prisma.studentProgress.findMany({
        where: { userId: id },
        include: {
          module: { select: { id: true, title: true, level: true } },
        },
        orderBy: [{ module: { level: 'asc' } }, { module: { order: 'asc' } }],
      }),
      prisma.submission.findMany({
        where: { userId: id },
        include: {
          assignment: { select: { id: true, title: true, points: true } },
        },
        orderBy: { submittedAt: 'desc' },
      }),
      prisma.pasteAttempt.count({ where: { userId: id } }),
      prisma.linuxSession.count({ where: { userId: id, status: 'ACTIVE' } }),
    ]);

    const progressPerModule = progress.map((p) => ({
      moduleId: p.module.id,
      moduleTitle: p.module.title,
      level: p.module.level,
      status: p.status,
      score: p.score,
      completedAt: p.completedAt,
    }));

    const submissionScores = submissions.map((s) => ({
      assignmentId: s.assignment.id,
      assignmentTitle: s.assignment.title,
      points: s.assignment.points,
      score: s.score,
      attempts: s.attempts,
      status: s.status,
      submittedAt: s.submittedAt,
    }));

    const averageScore = submissions.length > 0
      ? Math.round(submissions.reduce((sum, s) => sum + (s.score ?? 0), 0) / submissions.length)
      : 0;

    res.json({
      success: true,
      data: {
        student,
        stats: {
          modulesCompleted: progress.filter((p) => p.status === 'COMPLETED').length,
          modulesInProgress: progress.filter((p) => p.status === 'IN_PROGRESS').length,
          totalSubmissions: submissions.length,
          averageScore,
          pasteAttempts,
          activeSessions,
        },
        progressPerModule,
        submissionScores,
      },
    });
  } catch (error) {
    next(error);
  }
}
