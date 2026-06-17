import { Request, Response, NextFunction } from 'express';
import { z } from 'zod';
import crypto from 'crypto';
import { prisma } from '../lib/prisma.js';
import { Prisma } from '@prisma/client';
import { NotFoundError, AppError, ValidationError } from '../utils/errors.js';
import { logger } from '../utils/logger.js';

const createClassSchema = z.object({
  name: z.string().min(3, 'Nama kelas minimal 3 karakter').max(100, 'Nama kelas maksimal 100 karakter'),
  description: z.string().max(500).optional(),
  teacherId: z.string().uuid().optional(),
});

const updateClassSchema = z.object({
  name: z.string().min(3).max(100).optional(),
  description: z.string().max(500).nullable().optional(),
  isActive: z.boolean().optional(),
});

const joinByCodeSchema = z.object({
  code: z.string().min(1, 'Kode kelas harus diisi'),
});

const addMemberSchema = z.object({
  userId: z.string().uuid('ID user tidak valid'),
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

function generateClassCode(): string {
  return crypto.randomBytes(5).toString('base64url').toUpperCase().slice(0, 8);
}

export async function listTeachers(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const teachers = await prisma.user.findMany({
      where: { role: { in: ['GURU', 'SUPERADMIN'] }, isActive: true },
      select: { id: true, name: true, email: true },
      orderBy: { name: 'asc' },
    });
    res.json({ success: true, data: teachers });
  } catch (error) {
    next(error);
  }
}

export async function listClasses(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const user = req.user!;
    const { page, limit, skip } = parsePagination(req.query as Record<string, unknown>);

    let where: Prisma.ClassWhereInput = {};

    if (user.role === 'GURU') {
      where = { teacherId: user.userId };
    } else if (user.role === 'SISWA') {
      const memberships = await prisma.classMember.findMany({
        where: { userId: user.userId },
        select: { classId: true },
      });
      where = { id: { in: memberships.map((m) => m.classId) } };
    }

    const [classes, total] = await Promise.all([
      prisma.class.findMany({
        where,
        include: {
          _count: { select: { members: true, modules: true, assignments: true } },
          teacher: { select: { id: true, name: true, email: true } },
        },
        skip,
        take: limit,
        orderBy: { createdAt: 'desc' },
      }),
      prisma.class.count({ where }),
    ]);

    res.json({
      success: true,
      data: {
        classes,
        total,
        page,
        totalPages: Math.ceil(total / limit),
      },
    });
  } catch (error) {
    next(error);
  }
}

export async function getClass(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const classData = await prisma.class.findUnique({
      where: { id: req.params.id },
      include: {
        _count: { select: { members: true, modules: true, assignments: true } },
        teacher: { select: { id: true, name: true, email: true, avatar: true } },
        members: {
          include: {
            user: {
              select: { id: true, name: true, email: true, avatar: true, role: true },
            },
          },
          orderBy: { joinedAt: 'asc' },
        },
      },
    });

    if (!classData) {
      throw new NotFoundError('Kelas tidak ditemukan');
    }

    res.json({ success: true, data: classData });
  } catch (error) {
    next(error);
  }
}

export async function createClass(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const parsed = createClassSchema.safeParse(req.body);
    if (!parsed.success) {
      const errors: Record<string, string[]> = {};
      for (const issue of parsed.error.issues) {
        const path = issue.path.join('.');
        if (!errors[path]) errors[path] = [];
        errors[path].push(issue.message);
      }
      throw new ValidationError(errors);
    }

    const { name, description, teacherId } = parsed.data;
    const actualTeacherId = teacherId || req.user!.userId;

    const teacher = await prisma.user.findUnique({ where: { id: actualTeacherId } });
    if (!teacher || (teacher.role !== 'GURU' && teacher.role !== 'SUPERADMIN')) {
      throw new AppError('Teacher tidak valid', 400);
    }

    let code: string;
    let codeExists = true;
    do {
      code = generateClassCode();
      codeExists = !!(await prisma.class.findUnique({ where: { code } }));
    } while (codeExists);

    const classData = await prisma.class.create({
      data: { name, description, code, teacherId: actualTeacherId },
      include: {
        _count: { select: { members: true } },
        teacher: { select: { id: true, name: true, email: true } },
      },
    });

    logger.info(`Class created: ${classData.name} (${classData.code}) by teacher ${actualTeacherId}`);
    res.status(201).json({ success: true, message: 'Kelas berhasil dibuat', data: classData });
  } catch (error) {
    next(error);
  }
}

export async function updateClass(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const parsed = updateClassSchema.safeParse(req.body);
    if (!parsed.success) {
      const errors: Record<string, string[]> = {};
      for (const issue of parsed.error.issues) {
        const path = issue.path.join('.');
        if (!errors[path]) errors[path] = [];
        errors[path].push(issue.message);
      }
      throw new ValidationError(errors);
    }

    const existing = await prisma.class.findUnique({ where: { id: req.params.id } });
    if (!existing) {
      throw new NotFoundError('Kelas tidak ditemukan');
    }

    const classData = await prisma.class.update({
      where: { id: req.params.id },
      data: parsed.data,
      include: {
        _count: { select: { members: true } },
        teacher: { select: { id: true, name: true } },
      },
    });

    res.json({ success: true, message: 'Kelas berhasil diperbarui', data: classData });
  } catch (error) {
    next(error);
  }
}

export async function deleteClass(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const existing = await prisma.class.findUnique({ where: { id: req.params.id } });
    if (!existing) {
      throw new NotFoundError('Kelas tidak ditemukan');
    }

    await prisma.class.update({
      where: { id: req.params.id },
      data: { isActive: false },
    });

    logger.info(`Class archived: ${existing.name}`);
    res.json({ success: true, message: 'Kelas berhasil diarsipkan' });
  } catch (error) {
    next(error);
  }
}

export async function getMembers(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const existing = await prisma.class.findUnique({ where: { id: req.params.id } });
    if (!existing) {
      throw new NotFoundError('Kelas tidak ditemukan');
    }

    const members = await prisma.classMember.findMany({
      where: { classId: req.params.id },
      include: {
        user: {
          select: { id: true, name: true, email: true, avatar: true, role: true, isActive: true },
        },
      },
      orderBy: { joinedAt: 'desc' },
    });

    res.json({ success: true, data: members });
  } catch (error) {
    next(error);
  }
}

export async function addMember(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const parsed = addMemberSchema.safeParse(req.body);
    if (!parsed.success) {
      const errors: Record<string, string[]> = {};
      for (const issue of parsed.error.issues) {
        const path = issue.path.join('.');
        if (!errors[path]) errors[path] = [];
        errors[path].push(issue.message);
      }
      throw new ValidationError(errors);
    }

    const { userId } = parsed.data;

    const [classData, user] = await Promise.all([
      prisma.class.findUnique({ where: { id: req.params.id } }),
      prisma.user.findUnique({ where: { id: userId } }),
    ]);

    if (!classData) {
      throw new NotFoundError('Kelas tidak ditemukan');
    }
    if (!user) {
      throw new NotFoundError('User tidak ditemukan');
    }

    const existingMember = await prisma.classMember.findUnique({
      where: { classId_userId: { classId: req.params.id, userId } },
    });
    if (existingMember) {
      throw new AppError('User sudah menjadi anggota kelas ini', 409);
    }

    const member = await prisma.classMember.create({
      data: { classId: req.params.id, userId },
      include: {
        user: { select: { id: true, name: true, email: true, role: true } },
      },
    });

    logger.info(`User ${user.email} added to class ${classData.name}`);
    res.status(201).json({ success: true, message: 'Anggota berhasil ditambahkan', data: member });
  } catch (error) {
    next(error);
  }
}

export async function removeMember(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const { id, userId } = req.params;

    const [classData, member] = await Promise.all([
      prisma.class.findUnique({ where: { id } }),
      prisma.classMember.findUnique({
        where: { classId_userId: { classId: id, userId } },
      }),
    ]);

    if (!classData) {
      throw new NotFoundError('Kelas tidak ditemukan');
    }
    if (!member) {
      throw new NotFoundError('Anggota tidak ditemukan di kelas ini');
    }

    await prisma.classMember.delete({
      where: { classId_userId: { classId: id, userId } },
    });

    logger.info(`User ${userId} removed from class ${classData.name}`);
    res.json({ success: true, message: 'Anggota berhasil dihapus dari kelas' });
  } catch (error) {
    next(error);
  }
}

export async function joinByCode(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const parsed = joinByCodeSchema.safeParse(req.body);
    if (!parsed.success) {
      const errors: Record<string, string[]> = {};
      for (const issue of parsed.error.issues) {
        const path = issue.path.join('.');
        if (!errors[path]) errors[path] = [];
        errors[path].push(issue.message);
      }
      throw new ValidationError(errors);
    }

    const { code } = parsed.data;
    const userId = req.user!.userId;

    const classData = await prisma.class.findUnique({ where: { code } });
    if (!classData) {
      throw new NotFoundError('Kelas tidak ditemukan');
    }
    if (!classData.isActive) {
      throw new AppError('Kelas sudah tidak aktif', 400);
    }

    const existingMember = await prisma.classMember.findUnique({
      where: { classId_userId: { classId: classData.id, userId } },
    });
    if (existingMember) {
      throw new AppError('Anda sudah terdaftar di kelas ini', 409);
    }

    const member = await prisma.classMember.create({
      data: { classId: classData.id, userId },
      include: {
        class: { select: { id: true, name: true, code: true } },
      },
    });

    logger.info(`User ${userId} joined class ${classData.name} via code`);
    res.status(201).json({ success: true, message: 'Berhasil bergabung ke kelas', data: member });
  } catch (error) {
    next(error);
  }
}

export async function getClassProgress(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const { id } = req.params;

    const classData = await prisma.class.findUnique({ where: { id } });
    if (!classData) {
      throw new NotFoundError('Kelas tidak ditemukan');
    }

    const members = await prisma.classMember.findMany({
      where: { classId: id },
      include: {
        user: {
          select: { id: true, name: true, email: true },
          include: {
            progress: true,
            submissions: true,
          },
        },
      },
    });

    const progressData = members.map((member) => {
      const { progress, submissions } = member.user;
      const modulesCompleted = progress.filter((p) => p.status === 'COMPLETED').length;
      const assignmentsPassed = submissions.filter(
        (s) => s.status === 'GRADED' && s.score !== null && s.score >= 70
      ).length;
      const averageScore =
        submissions.length > 0
          ? Math.round(
              submissions.reduce((sum, s) => sum + (s.score ?? 0), 0) / submissions.length
            )
          : 0;

      return {
        userId: member.user.id,
        name: member.user.name,
        modulesCompleted,
        assignmentsPassed,
        averageScore,
      };
    });

    res.json({ success: true, data: progressData });
  } catch (error) {
    next(error);
  }
}
