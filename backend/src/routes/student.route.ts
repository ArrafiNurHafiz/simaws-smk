import { Router, Request, Response, NextFunction } from 'express';
import { z } from 'zod';
import { prisma } from '../lib/prisma.js';
import { authenticate } from '../middleware/auth.middleware.js';
import { NotFoundError, AppError } from '../utils/errors.js';

const router = Router();

router.get('/dashboard', authenticate, async (req: Request, res: Response, next: NextFunction) => {
  try {
    const userId = req.user!.userId;

    const memberships = await prisma.classMember.findMany({
      where: { userId },
      select: { classId: true },
    });
    const classIds = memberships.map(m => m.classId);

    const [assignments, submissions, progress, achievements, notifications, awsResources, linuxSessions] = await Promise.all([
      prisma.assignment.findMany({
        where: { classId: { in: classIds }, isPublished: true },
        select: { id: true, title: true, deadline: true, class: { select: { name: true } } },
      }),
      prisma.submission.findMany({
        where: { userId },
        include: { assignment: { select: { title: true, points: true } } },
      }),
      prisma.studentProgress.findMany({
        where: { userId },
        include: { module: { select: { id: true, title: true, level: true, class: { select: { id: true, name: true } } } } },
      }),
      prisma.achievement.findMany({ where: { userId } }),
      prisma.notification.findMany({ where: { userId }, take: 5, orderBy: { createdAt: 'desc' } }),
      prisma.awsResource.findMany({ where: { userId } }),
      prisma.linuxSession.findMany({ where: { userId } }),
    ]);

    const now = new Date();
    const submissionMap = new Map(submissions.map(s => [s.assignmentId, s]));

    const pendingTasks = assignments.filter(a => {
      const sub = submissionMap.get(a.id);
      if (!sub) return true;
      if (sub.status === 'DRAFT') return true;
      if (sub.status === 'SUBMITTED' && a.deadline && new Date(a.deadline) < now) return true;
      return false;
    }).length;

    const completedTasks = submissions.filter(s => s.status === 'GRADED').length;
    const graded = submissions.filter(s => s.score !== null);
    const avgScore = graded.length > 0 ? Math.round(graded.reduce((sum, s) => sum + s.score!, 0) / graded.length) : 0;

    const classProgressMap = new Map<string, { name: string; modules: { name: string; progress: number }[] }>();
    progress.forEach(p => {
      const cls = p.module.class;
      const key = cls?.id ?? 'general';
      if (!classProgressMap.has(key)) {
        classProgressMap.set(key, { name: cls?.name ?? 'Umum', modules: [] });
      }
      classProgressMap.get(key)!.modules.push({
        name: p.module.title,
        progress: p.status === 'COMPLETED' ? 100 : p.status === 'IN_PROGRESS' ? 50 : 0,
      });
    });
    const progressAreas = Array.from(classProgressMap.entries()).map(([_, val]) => ({
      name: val.name,
      level: `${val.modules.length} modul`,
      percentage: val.modules.length > 0
        ? Math.round(val.modules.reduce((sum, m) => sum + m.progress, 0) / val.modules.length)
        : 0,
      modules: val.modules,
    }));

    const activityList: { type: 'tugas' | 'modul' | 'badge'; title: string; timestamp: string }[] = [];

    submissions
      .filter(s => s.status === 'SUBMITTED' || s.status === 'GRADED')
      .forEach(s => {
        activityList.push({
          type: 'tugas',
          title: s.assignment.title,
          timestamp: s.submittedAt.toISOString(),
        });
      });

    progress
      .filter(p => p.status === 'COMPLETED' && p.completedAt)
      .forEach(p => {
        activityList.push({
          type: 'modul',
          title: p.module.title,
          timestamp: p.completedAt!.toISOString(),
        });
      });

    achievements.forEach(a => {
      activityList.push({
        type: 'badge',
        title: a.badgeCode,
        timestamp: a.earnedAt.toISOString(),
      });
    });

    activityList.sort((a, b) => new Date(b.timestamp).getTime() - new Date(a.timestamp).getTime());
    const activities = activityList.slice(0, 10);

    const allDates = new Set<string>();
    submissions.filter(s => s.status === 'SUBMITTED' || s.status === 'GRADED').forEach(s => {
      allDates.add(s.submittedAt.toISOString().split('T')[0]);
    });
    progress.filter(p => p.status === 'COMPLETED' && p.completedAt).forEach(p => {
      allDates.add(p.completedAt!.toISOString().split('T')[0]);
    });
    achievements.forEach(a => {
      allDates.add(a.earnedAt.toISOString().split('T')[0]);
    });

    let streak = 0;
    const today = new Date();
    today.setHours(0, 0, 0, 0);
    for (let i = 0; ; i++) {
      const d = new Date(today);
      d.setDate(d.getDate() - i);
      const key = d.toISOString().split('T')[0];
      if (allDates.has(key)) {
        streak++;
      } else if (i > 0) {
        break;
      }
    }

    const instancesActive = awsResources.filter(r => r.status === 'RUNNING').length;
    const containersActive = linuxSessions.filter(s => s.status === 'ACTIVE').length;

    res.json({
      success: true,
      data: {
        pendingTasks,
        completedTasks,
        avgScore,
        streak,
        progressAreas,
        activities,
        resources: {
          storageUsed: instancesActive + containersActive,
          storageTotal: 5,
          instancesActive,
          instancesMax: 3,
          containersActive,
          containersMax: 2,
        },
      },
    });
  } catch (error) {
    next(error);
  }
});

router.get('/classes/:id', authenticate, async (req: Request, res: Response, next: NextFunction) => {
  try {
    const userId = req.user!.userId;
    const classId = req.params.id;

    const classData = await prisma.class.findUnique({
      where: { id: classId },
      include: {
        teacher: { select: { id: true, name: true, email: true, avatar: true } },
        _count: { select: { members: true, modules: true, assignments: true } },
        members: {
          include: {
            user: { select: { id: true, name: true, email: true, avatar: true } },
          },
          orderBy: { joinedAt: 'asc' },
        },
        modules: {
          where: { isPublished: true },
          orderBy: [{ level: 'asc' }, { order: 'asc' }],
          include: {
            _count: { select: { assignments: true } },
          },
        },
        assignments: {
          where: { isPublished: true },
          orderBy: { createdAt: 'desc' },
        },
      },
    });

    if (!classData) throw new NotFoundError('Kelas tidak ditemukan');

    const isMember = classData.members.some(m => m.userId === userId);
    if (!isMember) throw new AppError('Anda bukan anggota kelas ini', 403);

    const [submissions, progress] = await Promise.all([
      prisma.submission.findMany({
        where: { userId, assignment: { classId } },
      }),
      prisma.studentProgress.findMany({
        where: { userId, module: { classId } },
      }),
    ]);

    const assignmentsWithStatus = classData.assignments.map(a => {
      const sub = submissions.find(s => s.assignmentId === a.id);
      const deadlinePassed = a.deadline && new Date(a.deadline) < new Date();
      let status = 'pending';
      if (sub?.status === 'GRADED') status = 'completed';
      else if (sub?.status === 'SUBMITTED') status = 'submitted';
      else if (deadlinePassed) status = 'late';
      return {
        id: a.id,
        title: a.title,
        description: a.description,
        type: a.type,
        points: a.points,
        deadline: a.deadline,
        timeLimit: a.timeLimit,
        status,
        score: sub?.score ?? null,
        submissionId: sub?.id ?? null,
      };
    });

    const modulesWithProgress = classData.modules.map(m => {
      const prog = progress.find(p => p.moduleId === m.id);
      return {
        id: m.id,
        title: m.title,
        description: m.description,
        level: m.level,
        order: m.order,
        assignmentCount: m._count.assignments,
        status: prog?.status ?? 'NOT_STARTED',
        progress: prog?.status === 'COMPLETED' ? 100 : prog?.status === 'IN_PROGRESS' ? 50 : 0,
      };
    });

    const completedAssignments = assignmentsWithStatus.filter(a => a.status === 'completed').length;
    const totalAssignments = assignmentsWithStatus.length;

    res.json({
      success: true,
      data: {
        id: classData.id,
        name: classData.name,
        code: classData.code,
        description: classData.description,
        teacher: classData.teacher,
        memberCount: classData._count.members,
        members: classData.members.map(m => m.user),
        assignments: assignmentsWithStatus,
        modules: modulesWithProgress,
        completedAssignments,
        totalAssignments,
      },
    });
  } catch (error) {
    next(error);
  }
});

router.get('/assignments', authenticate, async (req: Request, res: Response, next: NextFunction) => {
  try {
    const userId = req.user!.userId;

    const memberships = await prisma.classMember.findMany({
      where: { userId },
      select: { classId: true },
    });
    const classIds = memberships.map(m => m.classId);

    const assignments = await prisma.assignment.findMany({
      where: {
        classId: { in: classIds },
        isPublished: true,
      },
      include: {
        class: { select: { id: true, name: true } },
        module: { select: { id: true, title: true } },
      },
      orderBy: { createdAt: 'desc' },
    });

    const submissions = await prisma.submission.findMany({
      where: {
        userId,
        assignmentId: { in: assignments.map(a => a.id) },
      },
    });

    const result = assignments.map(a => {
      const sub = submissions.find(s => s.assignmentId === a.id);
      const now = new Date();
      const deadlinePassed = a.deadline && a.deadline < now;
      let status = 'pending';
      if (sub?.status === 'GRADED') status = 'completed';
      else if (deadlinePassed) status = 'late';
      else if (sub?.status === 'SUBMITTED') status = 'submitted';

      return {
        id: a.id,
        title: a.title,
        description: a.description,
        type: a.type,
        points: a.points,
        deadline: a.deadline,
        timeLimit: a.timeLimit,
        status,
        score: sub?.score ?? null,
        submissionId: sub?.id ?? null,
        attempts: sub?.attempts ?? 0,
        className: a.class.name,
        moduleName: a.module?.title ?? null,
      };
    });

    res.json({ success: true, data: result });
  } catch (error) {
    next(error);
  }
});

router.get('/assignments/:id', authenticate, async (req: Request, res: Response, next: NextFunction) => {
  try {
    const userId = req.user!.userId;
    const assignmentId = req.params.id;

    const assignment = await prisma.assignment.findUnique({
      where: { id: assignmentId },
      include: {
        class: { select: { id: true, name: true } },
        module: { select: { id: true, title: true, level: true } },
        validators: { select: { id: true, type: true, hint1: true, hint2: true, hint3: true } },
        _count: { select: { submissions: true } },
      },
    });
    if (!assignment) throw new NotFoundError('Tugas tidak ditemukan');

    const membership = await prisma.classMember.findUnique({
      where: { classId_userId: { classId: assignment.classId, userId } },
    });
    if (!membership) throw new AppError('Anda tidak terdaftar di kelas ini', 403);

    const submission = await prisma.submission.findUnique({
      where: { assignmentId_userId: { assignmentId, userId } },
    });

    const deadlinePassed = assignment.deadline && new Date(assignment.deadline) < new Date();
    let status = 'pending';
    if (submission?.status === 'GRADED') status = 'completed';
    else if (submission?.status === 'SUBMITTED' || submission?.status === 'LATE') status = 'submitted';
    else if (deadlinePassed) status = 'late';

    res.json({
      success: true,
      data: {
        id: assignment.id,
        title: assignment.title,
        description: assignment.description,
        type: assignment.type,
        points: assignment.points,
        deadline: assignment.deadline,
        timeLimit: assignment.timeLimit,
        createdAt: assignment.createdAt,
        className: assignment.class.name,
        module: assignment.module,
        status,
        submission: submission
          ? {
              id: submission.id,
              status: submission.status,
              score: submission.score,
              attempts: submission.attempts,
              hintUsed: submission.hintUsed,
              submittedAt: submission.submittedAt,
              gradedAt: submission.gradedAt,
            }
          : null,
        validators: assignment.validators,
      },
    });
  } catch (error) {
    next(error);
  }
});

router.post('/assignments/:id/submit', authenticate, async (req: Request, res: Response, next: NextFunction) => {
  try {
    const userId = req.user!.userId;
    const assignmentId = req.params.id;

    const assignment = await prisma.assignment.findUnique({
      where: { id: assignmentId },
      include: { module: true },
    });
    if (!assignment) throw new NotFoundError('Tugas tidak ditemukan');

    const membership = await prisma.classMember.findUnique({
      where: { classId_userId: { classId: assignment.classId, userId } },
    });
    if (!membership) throw new AppError('Anda tidak terdaftar di kelas ini', 403);

    // Pre-submission validation: check if student has started the module
    if (assignment.moduleId) {
      const progress = await prisma.studentProgress.findUnique({
        where: { userId_moduleId: { userId, moduleId: assignment.moduleId } },
      });
      if (!progress || progress.status === 'NOT_STARTED') {
        throw new AppError('Anda harus memulai modul ini terlebih dahulu sebelum mengumpulkan tugas. Buka modul dan klik "Mulai Belajar" terlebih dahulu.', 400);
      }
    }

    // Pre-submission validation: for PRACTICE type, require active Linux session
    if (assignment.type === 'PRACTICE') {
      const session = await prisma.linuxSession.findFirst({
        where: { userId, status: 'ACTIVE' },
      });
      if (!session) {
        throw new AppError('Anda harus memulai sesi terminal Linux terlebih dahulu untuk mengerjakan tugas praktik ini. Buka terminal dan klik "Mulai Sesi" terlebih dahulu.', 400);
      }
    }

    // Pre-submission validation: for AWS_SERVICE type, require relevant AWS resource created
    if (assignment.type === 'AWS_SERVICE' && assignment.module) {
      // Check if student has created any AWS resource for this module's topic
      // This is optional - could be more specific based on module content
    }

    const deadlinePassed = assignment.deadline && assignment.deadline < new Date();
    const submitStatus = deadlinePassed ? 'LATE' : 'SUBMITTED';

    const submission = await prisma.submission.upsert({
      where: { assignmentId_userId: { assignmentId, userId } },
      create: {
        assignmentId,
        userId,
        status: submitStatus,
        attempts: 1,
      },
      update: {
        status: submitStatus,
        attempts: { increment: 1 },
        submittedAt: new Date(),
      },
    });

    res.json({ success: true, data: submission, message: 'Tugas berhasil dikumpulkan' });
  } catch (error) {
    next(error);
  }
});

router.get('/modules', authenticate, async (req: Request, res: Response, next: NextFunction) => {
  try {
    const userId = req.user!.userId;
    const { classId } = req.query;

    const memberships = await prisma.classMember.findMany({
      where: { userId },
      select: { classId: true },
    });
    const classIds = memberships.map(m => m.classId);

    const where: Record<string, unknown> = {
      isPublished: true,
    };
    if (classId) {
      where.classId = classId as string;
    } else {
      where.classId = { in: classIds };
    }

    const modules = await prisma.module.findMany({
      where: where as any,
      include: {
        prerequisiteModule: { select: { id: true, title: true } },
        _count: { select: { assignments: true } },
        class: { select: { id: true, name: true } },
      },
      orderBy: [{ level: 'asc' }, { order: 'asc' }],
    });

    const progress = await prisma.studentProgress.findMany({
      where: { userId, moduleId: { in: modules.map(m => m.id) } },
    });

    const result = modules.map(m => {
      const prog = progress.find(p => p.moduleId === m.id);
      const isLocked = m.prerequisiteModule
        ? !progress.some(p => p.moduleId === m.prerequisiteModuleId && p.status === 'COMPLETED')
        : false;

      return {
        id: m.id,
        title: m.title,
        description: m.description,
        level: m.level,
        order: m.order,
        assignmentCount: m._count.assignments,
        className: m.class?.name ?? null,
        status: prog?.status ?? 'NOT_STARTED',
        progress: prog?.status === 'COMPLETED' ? 100 : prog?.status === 'IN_PROGRESS' ? 50 : 0,
        locked: isLocked,
        prerequisiteTitle: m.prerequisiteModule?.title ?? null,
      };
    });

    res.json({ success: true, data: result });
  } catch (error) {
    next(error);
  }
});

const updateProfileSchema = z.object({
  name: z.string().min(1).max(100).optional(),
  avatar: z.string().nullable().optional(),
});

router.get('/profile', authenticate, async (req: Request, res: Response, next: NextFunction) => {
  try {
    const user = await prisma.user.findUnique({
      where: { id: req.user!.userId },
      select: {
        id: true, name: true, email: true, role: true, avatar: true, createdAt: true,
        _count: { select: { submissions: true, progress: true } },
      },
    });
    if (!user) throw new NotFoundError('User tidak ditemukan');

    const achievements = await prisma.achievement.findMany({
      where: { userId: user.id },
      orderBy: { earnedAt: 'desc' },
    });

    const submissions = await prisma.submission.findMany({
      where: { userId: user.id },
      include: { assignment: { select: { title: true, points: true } } },
      orderBy: { submittedAt: 'desc' },
      take: 10,
    });

    res.json({
      success: true,
      data: {
        ...user,
        achievements,
        recentSubmissions: submissions,
      },
    });
  } catch (error) {
    next(error);
  }
});

router.patch('/profile', authenticate, async (req: Request, res: Response, next: NextFunction) => {
  try {
    const parsed = updateProfileSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ success: false, errors: parsed.error.flatten().fieldErrors });
      return;
    }

    const user = await prisma.user.update({
      where: { id: req.user!.userId },
      data: parsed.data,
      select: { id: true, name: true, email: true, role: true, avatar: true },
    });

    res.json({ success: true, data: user, message: 'Profil berhasil diperbarui' });
  } catch (error) {
    next(error);
  }
});

export default router;
