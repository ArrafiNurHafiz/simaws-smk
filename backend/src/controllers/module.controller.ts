import { Request, Response, NextFunction } from 'express';
import { z } from 'zod';
import { prisma } from '../lib/prisma.js';
import { NotFoundError, AppError } from '../utils/errors.js';

const createModuleSchema = z.object({
  title: z.string().min(1, 'Judul modul harus diisi').max(200),
  description: z.string().optional(),
  content: z.string().min(1, 'Konten modul harus diisi'),
  level: z.number().int().min(1).default(1),
  order: z.number().int().min(0).default(0),
  classId: z.string().uuid(),
  prerequisiteModuleId: z.string().uuid().optional(),
});

const updateModuleSchema = z.object({
  title: z.string().min(1).max(200).optional(),
  description: z.string().optional(),
  content: z.string().min(1).optional(),
  level: z.number().int().min(1).optional(),
  order: z.number().int().min(0).optional(),
  prerequisiteModuleId: z.string().uuid().nullable().optional(),
});

export async function listModules(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const { classId, level } = req.query;
    const where: Record<string, unknown> = {};

    if (classId) where.classId = classId as string;
    if (level) where.level = parseInt(level as string, 10);

    const modules = await prisma.module.findMany({
      where,
      include: {
        _count: { select: { assignments: true } },
        prerequisiteModule: { select: { id: true, title: true } },
      },
      orderBy: [{ level: 'asc' }, { order: 'asc' }],
    });

    res.json({ success: true, data: modules });
  } catch (error) {
    next(error);
  }
}

export async function getModule(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const module = await prisma.module.findUnique({
      where: { id: req.params.id },
      include: {
        assignments: {
          include: { validators: true },
          orderBy: { createdAt: 'asc' },
        },
        prerequisiteModule: { select: { id: true, title: true } },
      },
    });

    if (!module) {
      throw new NotFoundError('Modul tidak ditemukan');
    }

    res.json({ success: true, data: module });
  } catch (error) {
    next(error);
  }
}

export async function createModule(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const parsed = createModuleSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ success: false, errors: parsed.error.flatten().fieldErrors });
      return;
    }

    if (parsed.data.prerequisiteModuleId) {
      const prereq = await prisma.module.findUnique({ where: { id: parsed.data.prerequisiteModuleId } });
      if (!prereq) {
        throw new NotFoundError('Modul prerequisite tidak ditemukan');
      }
    }

    const module = await prisma.module.create({ data: parsed.data });

    res.status(201).json({ success: true, data: module });
  } catch (error) {
    next(error);
  }
}

export async function updateModule(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const parsed = updateModuleSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ success: false, errors: parsed.error.flatten().fieldErrors });
      return;
    }

    const existing = await prisma.module.findUnique({ where: { id: req.params.id } });
    if (!existing) {
      throw new NotFoundError('Modul tidak ditemukan');
    }

    if (parsed.data.prerequisiteModuleId) {
      const prereq = await prisma.module.findUnique({ where: { id: parsed.data.prerequisiteModuleId } });
      if (!prereq) {
        throw new NotFoundError('Modul prerequisite tidak ditemukan');
      }
      if (parsed.data.prerequisiteModuleId === req.params.id) {
        throw new AppError('Modul tidak bisa menjadi prerequisite dirinya sendiri', 400);
      }
    }

    const module = await prisma.module.update({
      where: { id: req.params.id },
      data: parsed.data,
    });

    res.json({ success: true, data: module });
  } catch (error) {
    next(error);
  }
}

export async function deleteModule(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const existing = await prisma.module.findUnique({ where: { id: req.params.id } });
    if (!existing) {
      throw new NotFoundError('Modul tidak ditemukan');
    }

    await prisma.module.delete({ where: { id: req.params.id } });

    res.json({ success: true, message: 'Modul berhasil dihapus' });
  } catch (error) {
    next(error);
  }
}

export async function togglePublish(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const existing = await prisma.module.findUnique({ where: { id: req.params.id } });
    if (!existing) {
      throw new NotFoundError('Modul tidak ditemukan');
    }

    const module = await prisma.module.update({
      where: { id: req.params.id },
      data: { isPublished: !existing.isPublished },
    });

    res.json({
      success: true,
      data: module,
      message: module.isPublished ? 'Modul berhasil dipublikasikan' : 'Modul berhasil di-unpublish',
    });
  } catch (error) {
    next(error);
  }
}

export async function getProgress(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const userId = req.user!.userId;

    const progress = await prisma.studentProgress.findMany({
      where: { userId },
      include: {
        module: {
          select: { id: true, title: true, level: true, order: true },
        },
      },
      orderBy: [{ module: { level: 'asc' } }, { module: { order: 'asc' } }],
    });

    res.json({ success: true, data: progress });
  } catch (error) {
    next(error);
  }
}
