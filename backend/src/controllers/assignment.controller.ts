import { Request, Response, NextFunction } from 'express';
import { z } from 'zod';
import { prisma } from '../lib/prisma.js';
import { NotFoundError } from '../utils/errors.js';

const createAssignmentSchema = z.object({
  title: z.string().min(1, 'Judul tugas harus diisi').max(200),
  description: z.string().optional(),
  type: z.enum(['ESSAY', 'MULTIPLE_CHOICE', 'PRACTICE', 'AWS_SERVICE']).default('PRACTICE'),
  points: z.number().int().min(1).default(100),
  deadline: z.string().datetime().nullable().optional(),
  timeLimit: z.number().int().min(1).nullable().optional(),
  classId: z.string().uuid(),
  moduleId: z.string().uuid().optional(),
  validators: z.array(z.object({
    type: z.enum(['EQUAL', 'CONTAINS', 'REGEX', 'JSON_PATH', 'STATUS_CODE']),
    targetPath: z.string().min(1),
    expectedValue: z.string().min(1),
    hint1: z.string().optional(),
    hint2: z.string().optional(),
    hint3: z.string().optional(),
  })).optional(),
});

const updateAssignmentSchema = z.object({
  title: z.string().min(1).max(200).optional(),
  description: z.string().optional(),
  type: z.enum(['ESSAY', 'MULTIPLE_CHOICE', 'PRACTICE', 'AWS_SERVICE']).optional(),
  points: z.number().int().min(1).optional(),
  deadline: z.string().datetime().nullable().optional(),
  timeLimit: z.number().int().min(1).nullable().optional(),
  moduleId: z.string().uuid().nullable().optional(),
  isPublished: z.boolean().optional(),
  validators: z.array(z.object({
    type: z.enum(['EQUAL', 'CONTAINS', 'REGEX', 'JSON_PATH', 'STATUS_CODE']),
    targetPath: z.string().min(1),
    expectedValue: z.string().min(1),
    hint1: z.string().optional(),
    hint2: z.string().optional(),
    hint3: z.string().optional(),
  })).optional(),
});

export async function listAssignments(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const { classId, moduleId } = req.query;
    const where: Record<string, unknown> = {};
    if (classId) where.classId = classId;
    if (moduleId) where.moduleId = moduleId;

    const assignments = await prisma.assignment.findMany({
      where: where as any,
      include: {
        _count: { select: { submissions: true, validators: true } },
        class: { select: { id: true, name: true } },
        module: { select: { id: true, title: true } },
      },
      orderBy: { createdAt: 'desc' },
    });

    res.json({ success: true, data: assignments });
  } catch (error) {
    next(error);
  }
}

export async function getAssignment(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const assignment = await prisma.assignment.findUnique({
      where: { id: req.params.id },
      include: {
        validators: true,
        class: { select: { id: true, name: true } },
        module: { select: { id: true, title: true } },
        _count: { select: { submissions: true } },
      },
    });

    if (!assignment) throw new NotFoundError('Tugas tidak ditemukan');
    res.json({ success: true, data: assignment });
  } catch (error) {
    next(error);
  }
}

function resolveBody(req: Request): Record<string, unknown> {
  if (typeof req.body?.data === 'string') {
    try { return JSON.parse(req.body.data); } catch { return req.body; }
  }
  return req.body ?? {};
}

export async function createAssignment(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const parsed = createAssignmentSchema.safeParse(resolveBody(req));
    if (!parsed.success) {
      res.status(400).json({ success: false, errors: parsed.error.flatten().fieldErrors });
      return;
    }

    const { validators, deadline, ...data } = parsed.data;
    const classExists = await prisma.class.findUnique({ where: { id: data.classId } });
    if (!classExists) throw new NotFoundError('Kelas tidak ditemukan');

    if (data.moduleId) {
      const moduleExists = await prisma.module.findUnique({ where: { id: data.moduleId } });
      if (!moduleExists) throw new NotFoundError('Modul tidak ditemukan');
    }

    const assignment = await prisma.assignment.create({
      data: {
        title: data.title,
        description: data.description,
        type: data.type,
        points: data.points,
        deadline: deadline ? new Date(deadline) : undefined,
        timeLimit: data.timeLimit,
        classId: data.classId,
        moduleId: data.moduleId,
        validators: validators ? { create: validators } : undefined,
      },
      include: { validators: true },
    });

    res.status(201).json({ success: true, data: assignment });
  } catch (error) {
    next(error);
  }
}

export async function updateAssignment(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const parsed = updateAssignmentSchema.safeParse(resolveBody(req));
    if (!parsed.success) {
      res.status(400).json({ success: false, errors: parsed.error.flatten().fieldErrors });
      return;
    }

    const existing = await prisma.assignment.findUnique({ where: { id: req.params.id } });
    if (!existing) throw new NotFoundError('Tugas tidak ditemukan');

    const { validators, deadline, ...data } = parsed.data;

    if (validators) {
      await prisma.assignmentValidator.deleteMany({ where: { assignmentId: req.params.id } });
    }

    const updateData: Record<string, unknown> = {};
    if (data.title !== undefined) updateData.title = data.title;
    if (data.description !== undefined) updateData.description = data.description;
    if (data.type !== undefined) updateData.type = data.type;
    if (data.points !== undefined) updateData.points = data.points;
    if (deadline !== undefined) updateData.deadline = deadline ? new Date(deadline) : null;
    if (data.timeLimit !== undefined) updateData.timeLimit = data.timeLimit;
    if (data.moduleId !== undefined) updateData.moduleId = data.moduleId;
    if (data.isPublished !== undefined) updateData.isPublished = data.isPublished;

    const assignment = await prisma.assignment.update({
      where: { id: req.params.id },
      data: {
        ...updateData,
        validators: validators ? { create: validators } : undefined,
      } as any,
      include: { validators: true },
    });

    res.json({ success: true, data: assignment });
  } catch (error) {
    next(error);
  }
}

export async function deleteAssignment(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const existing = await prisma.assignment.findUnique({ where: { id: req.params.id } });
    if (!existing) throw new NotFoundError('Tugas tidak ditemukan');
    await prisma.assignment.delete({ where: { id: req.params.id } });
    res.json({ success: true, message: 'Tugas berhasil dihapus' });
  } catch (error) {
    next(error);
  }
}

export async function togglePublish(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const existing = await prisma.assignment.findUnique({ where: { id: req.params.id } });
    if (!existing) throw new NotFoundError('Tugas tidak ditemukan');
    const assignment = await prisma.assignment.update({
      where: { id: req.params.id },
      data: { isPublished: !existing.isPublished },
    });
    res.json({
      success: true,
      data: assignment,
      message: assignment.isPublished ? 'Tugas berhasil dipublikasikan' : 'Tugas berhasil di-unpublish',
    });
  } catch (error) {
    next(error);
  }
}

const gradeSchema = z.object({ score: z.number().int().min(0).max(9999) });

export async function gradeSubmission(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const parsed = gradeSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ success: false, errors: parsed.error.flatten().fieldErrors });
      return;
    }
    const submission = await prisma.submission.findUnique({ where: { id: req.params.submissionId } });
    if (!submission) throw new NotFoundError('Submission tidak ditemukan');

    const updated = await prisma.submission.update({
      where: { id: req.params.submissionId },
      data: { score: parsed.data.score, status: 'GRADED', gradedAt: new Date() },
    });
    res.json({ success: true, data: updated, message: 'Nilai berhasil disimpan' });
  } catch (error) {
    next(error);
  }
}

export async function getSubmissions(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const submissions = await prisma.submission.findMany({
      where: { assignmentId: req.params.assignmentId },
      include: { user: { select: { id: true, name: true, email: true, avatar: true } } },
      orderBy: { submittedAt: 'desc' },
    });
    res.json({ success: true, data: submissions });
  } catch (error) {
    next(error);
  }
}

export async function exportGrades(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const submissions = await prisma.submission.findMany({
      where: { assignmentId: req.params.assignmentId },
      include: { user: { select: { name: true, email: true } }, assignment: { select: { title: true, points: true } } },
      orderBy: [{ score: 'desc' }, { submittedAt: 'desc' }],
    });

    const rows = submissions.map((s, i) => ({
      no: i + 1, nama: s.user.name, email: s.user.email,
      nilai: s.score ?? 0, status: s.status, submittedAt: s.submittedAt,
    }));

    res.json({
      success: true,
      data: {
        assignmentTitle: submissions[0]?.assignment.title ?? '',
        maxPoints: submissions[0]?.assignment.points ?? 0,
        rows,
      },
    });
  } catch (error) {
    next(error);
  }
}
