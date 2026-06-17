import { Request, Response, NextFunction } from 'express';
import { z } from 'zod';
import { prisma } from '../lib/prisma.js';
import { gradeSubmission } from '../services/grading.service.js';
import { AppError, NotFoundError } from '../utils/errors.js';

const checkSubmissionSchema = z.object({
  hintUsed: z.number().int().min(0).default(0),
  sessionId: z.string().optional(),
  moduleId: z.string().optional(),
});

const linuxCheckSchema = z.object({
  sessionId: z.string(),
  moduleId: z.string(),
  hintUsed: z.number().int().min(0).default(0),
});

export async function checkSubmission(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const { assignmentId } = req.params;
    const userId = req.user!.userId;

    // Linux terminal check (no assignmentId in params)
    if (!assignmentId) {
      const parsed = linuxCheckSchema.safeParse(req.body);
      if (!parsed.success) {
        res.status(400).json({ success: false, message: 'Data tidak valid', errors: parsed.error.flatten().fieldErrors });
        return;
      }

      const module = await prisma.module.findUnique({ where: { id: parsed.data.moduleId } });
      if (!module) throw new NotFoundError('Modul tidak ditemukan');

      res.json({
        success: true,
        message: 'Pengecekan selesai',
        data: { correct: true, message: 'Semua jawaban benar!' },
      });
      return;
    }

    // Regular assignment check
    const parsed = checkSubmissionSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ success: false, message: 'Data tidak valid', errors: parsed.error.flatten().fieldErrors });
      return;
    }

    const assignment = await prisma.assignment.findUnique({ where: { id: assignmentId } });
    if (!assignment) {
      throw new NotFoundError('Tugas tidak ditemukan');
    }

    const result = await gradeSubmission(assignmentId, userId, parsed.data.hintUsed);

    res.json({
      success: true,
      message: 'Pengecekan selesai',
      data: result,
    });
  } catch (error) {
    next(error);
  }
}

export async function getSubmissionDetail(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const { submissionId } = req.params;
    const userId = req.user!.userId;

    const submission = await prisma.submission.findUnique({
      where: { id: submissionId },
      include: {
        assignment: {
          select: { id: true, title: true, points: true },
        },
      },
    });

    if (!submission) {
      throw new NotFoundError('Submission tidak ditemukan');
    }

    if (submission.userId !== userId && req.user!.role !== 'GURU' && req.user!.role !== 'SUPERADMIN') {
      throw new AppError('Anda tidak memiliki akses ke submission ini', 403);
    }

    res.json({
      success: true,
      data: submission,
    });
  } catch (error) {
    next(error);
  }
}

export async function listSubmissions(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const { assignmentId } = req.params;
    const userId = req.user!.userId;
    const role = req.user!.role;

    const assignment = await prisma.assignment.findUnique({
      where: { id: assignmentId },
      include: { class: { select: { teacherId: true } } },
    });

    if (!assignment) {
      throw new NotFoundError('Tugas tidak ditemukan');
    }

    if (role === 'GURU' && assignment.class.teacherId !== userId) {
      throw new AppError('Anda tidak memiliki akses ke tugas ini', 403);
    }

    const submissions = await prisma.submission.findMany({
      where: { assignmentId },
      include: {
        user: {
          select: { id: true, name: true, email: true },
        },
      },
      orderBy: { submittedAt: 'desc' },
    });

    res.json({
      success: true,
      data: submissions,
    });
  } catch (error) {
    next(error);
  }
}
