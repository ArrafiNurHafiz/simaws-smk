import { Router, Request, Response, NextFunction } from 'express';
import { z } from 'zod';
import { prisma } from '../lib/prisma.js';
import { authenticate, requireRole } from '../middleware/auth.middleware.js';
import { NotFoundError, AppError } from '../utils/errors.js';

const router = Router();

router.use(authenticate);
router.use(requireRole('GURU'));

router.get('/dashboard', async (req: Request, res: Response, next: NextFunction) => {
  try {
    const teacherId = req.user!.userId;

    const classes = await prisma.class.findMany({
      where: { teacherId },
      select: { id: true, name: true, _count: { select: { members: true, assignments: true } } },
    });
    const classIds = classes.map(c => c.id);

    const [submissions, totalStudents] = await Promise.all([
      prisma.submission.findMany({
        where: { assignment: { classId: { in: classIds } } },
        include: { assignment: { select: { title: true, points: true, class: { select: { name: true } } } } },
      }),
      prisma.classMember.groupBy({
        by: ['classId'],
        where: { classId: { in: classIds } },
        _count: { id: true },
      }),
    ]);

    const ungraded = submissions.filter(s => s.status !== 'GRADED').length;
    const graded = submissions.filter(s => s.score !== null);
    const avgScore = graded.length > 0
      ? Math.round(graded.reduce((sum, s) => sum + s.score!, 0) / graded.length)
      : 0;

    res.json({
      success: true,
      data: {
        totalClasses: classes.length,
        totalStudents: totalStudents.reduce((sum, ts) => sum + ts._count.id, 0),
        totalAssignments: classes.reduce((sum, c) => sum + c._count.assignments, 0),
        totalSubmissions: submissions.length,
        ungraded,
        avgScore,
        classes: classes.map(c => ({
          id: c.id,
          name: c.name,
          studentCount: c._count.members,
          assignmentCount: c._count.assignments,
        })),
      },
    });
  } catch (error) {
    next(error);
  }
});

router.get('/assignments', async (req: Request, res: Response, next: NextFunction) => {
  try {
    const teacherId = req.user!.userId;

    const classes = await prisma.class.findMany({
      where: { teacherId },
      select: { id: true, name: true },
    });
    const classIds = classes.map(c => c.id);
    const classMap = new Map(classes.map(c => [c.id, c.name]));

    const assignments = await prisma.assignment.findMany({
      where: { classId: { in: classIds } },
      include: {
        module: { select: { id: true, title: true } },
        _count: { select: { submissions: true } },
      },
      orderBy: { createdAt: 'desc' },
    });

    const assignmentIds = assignments.map(a => a.id);
    const ungradedCounts = await prisma.submission.groupBy({
      by: ['assignmentId'],
      where: { assignmentId: { in: assignmentIds }, status: { not: 'GRADED' } },
      _count: { id: true },
    });
    const ungradedMap = new Map(ungradedCounts.map(u => [u.assignmentId, u._count.id]));

    const result = assignments.map(a => ({
      id: a.id,
      title: a.title,
      type: a.type,
      points: a.points,
      deadline: a.deadline,
      isPublished: a.isPublished,
      className: classMap.get(a.classId),
      moduleName: a.module?.title ?? null,
      submissionCount: a._count.submissions,
      ungradedCount: ungradedMap.get(a.id) ?? 0,
    }));

    res.json({ success: true, data: result });
  } catch (error) {
    next(error);
  }
});

router.get('/assignments/:id/submissions', async (req: Request, res: Response, next: NextFunction) => {
  try {
    const teacherId = req.user!.userId;
    const assignmentId = req.params.id;

    const assignment = await prisma.assignment.findUnique({
      where: { id: assignmentId },
      include: { class: { select: { id: true, teacherId: true, name: true } } },
    });
    if (!assignment) throw new NotFoundError('Tugas tidak ditemukan');
    if (assignment.class.teacherId !== teacherId) throw new AppError('Anda bukan pengajar kelas ini', 403);

    const submissions = await prisma.submission.findMany({
      where: { assignmentId },
      include: {
        user: { select: { id: true, name: true, email: true, avatar: true } },
      },
      orderBy: [{ status: 'asc' }, { submittedAt: 'desc' }],
    });

    res.json({
      success: true,
      data: {
        assignment: {
          id: assignment.id,
          title: assignment.title,
          type: assignment.type,
          points: assignment.points,
          deadline: assignment.deadline,
          className: assignment.class.name,
        },
        submissions: submissions.map(s => ({
          id: s.id,
          status: s.status,
          score: s.score,
          attempts: s.attempts,
          hintUsed: s.hintUsed,
          submittedAt: s.submittedAt,
          gradedAt: s.gradedAt,
          student: s.user,
        })),
      },
    });
  } catch (error) {
    next(error);
  }
});

const gradeSchema = z.object({
  score: z.number().int().min(0),
});

router.patch('/assignments/:id/submissions/:submissionId/grade', async (req: Request, res: Response, next: NextFunction) => {
  try {
    const teacherId = req.user!.userId;
    const { id: assignmentId, submissionId } = req.params;

    const parsed = gradeSchema.safeParse(req.body);
    if (!parsed.success) throw new AppError('Skor harus berupa angka positif', 400);

    const assignment = await prisma.assignment.findUnique({
      where: { id: assignmentId },
      include: { class: { select: { teacherId: true } } },
    });
    if (!assignment) throw new NotFoundError('Tugas tidak ditemukan');
    if (assignment.class.teacherId !== teacherId) throw new AppError('Anda bukan pengajar kelas ini', 403);

    if (parsed.data.score > assignment.points) {
      throw new AppError(`Skor maksimal adalah ${assignment.points}`, 400);
    }

    const submission = await prisma.submission.update({
      where: { id: submissionId },
      data: {
        score: parsed.data.score,
        status: 'GRADED',
        gradedAt: new Date(),
      },
    });

    res.json({ success: true, data: submission, message: 'Nilai berhasil disimpan' });
  } catch (error) {
    next(error);
  }
});

export default router;
