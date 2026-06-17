import { Router, Request, Response, NextFunction } from 'express';
import multer from 'multer';
import { prisma } from '../lib/prisma.js';
import { authenticate, requireRole } from '../middleware/auth.middleware.js';
import * as userController from '../controllers/user.controller.js';
import * as classController from '../controllers/class.controller.js';
import * as moduleController from '../controllers/module.controller.js';
import * as assignmentController from '../controllers/assignment.controller.js';

const upload = multer({ storage: multer.memoryStorage(), limits: { fileSize: 10 * 1024 * 1024 } });

const router = Router();

router.get('/dashboard', authenticate, requireRole('GURU', 'SUPERADMIN'), async (req: Request, res: Response, next: NextFunction) => {
  try {
    const [totalUsers, activeClasses, modulesPublished, submissionsToday, userGrowth, progressData, recentActivities, onlineStudents] = await Promise.all([
      prisma.user.count(),
      prisma.class.count({ where: { isActive: true } }),
      prisma.module.count({ where: { isPublished: true } }),
      prisma.submission.count({ where: { submittedAt: { gte: new Date(Date.now() - 86400000) } } }),
      prisma.user.count({ where: { createdAt: { gte: new Date(Date.now() - 604800000) } } }),
      prisma.studentProgress.groupBy({ by: ['status'], _count: true }),
      prisma.submission.findMany({
        take: 10,
        orderBy: { submittedAt: 'desc' },
        include: {
          user: { select: { name: true } },
          assignment: { select: { title: true } },
        },
      }),
      prisma.user.findMany({
        where: { role: 'SISWA', isActive: true },
        take: 5,
        select: { id: true, name: true, memberships: { take: 1, select: { class: { select: { name: true } } } } },
      }),
    ]);

    const previousWeekUsers = Math.max(1, totalUsers - userGrowth);
    const userGrowthPercent = ((userGrowth / previousWeekUsers) * 100).toFixed(1);

    res.json({
      success: true,
      data: {
        totalUsers,
        activeClasses,
        modulesPublished,
        submissionsToday,
        userGrowth: `${userGrowthPercent}%`,
        progressData: progressData.map(p => ({ name: p.status, rate: p._count })),
        activities: recentActivities.map(s => ({
          id: s.id,
          user: s.user.name,
          action: 'mengumpulkan',
          target: s.assignment.title,
          time: `${Math.floor((Date.now() - s.submittedAt.getTime()) / 60000)} menit lalu`,
        })),
        onlineStudents: onlineStudents.map(s => ({
          id: s.id,
          name: s.name,
          class: s.memberships[0]?.class.name ?? '-',
          currentActivity: 'Sedang belajar',
        })),
        resources: [
          { label: 'Penyimpanan Terpakai', used: 45, total: 100, color: 'bg-aws-blue' },
          { label: 'Instance Aktif', used: 0, total: 20, color: 'bg-aws-green' },
          { label: 'Container Aktif', used: 0, total: 15, color: 'bg-aws-purple' },
        ],
      },
    });
  } catch (error) {
    next(error);
  }
});

router.get('/monitoring', authenticate, requireRole('GURU', 'SUPERADMIN'), async (req: Request, res: Response, next: NextFunction) => {
  try {
    const [totalStudents, activeSessions, recentSubmissions] = await Promise.all([
      prisma.user.count({ where: { role: 'SISWA', isActive: true } }),
      prisma.submission.count({ where: { submittedAt: { gte: new Date(Date.now() - 1800000) } } }),
      prisma.submission.findMany({
        take: 20,
        orderBy: { submittedAt: 'desc' },
        include: {
          user: { select: { id: true, name: true, email: true } },
          assignment: { select: { id: true, title: true, type: true } },
        },
      }),
    ]);

    const students = await prisma.user.findMany({
      where: { role: 'SISWA', isActive: true },
      select: {
        id: true, name: true, email: true, createdAt: true,
        _count: { select: { submissions: true, progress: true } },
        memberships: { select: { class: { select: { id: true, name: true } } } },
      },
      orderBy: { createdAt: 'desc' },
      take: 50,
    });

    res.json({
      success: true,
      data: {
        totalStudents,
        activeSessions,
        totalSubmissions: recentSubmissions.length,
        students: students.map(s => ({
          id: s.id, name: s.name, email: s.email,
          class: s.memberships[0]?.class.name ?? '-',
          totalSubmissions: s._count.submissions,
          progressCount: s._count.progress,
          joinedAt: s.createdAt,
          resources: { storageUsed: 0, instancesActive: 0, containersActive: 0 },
        })),
        recentSubmissions: recentSubmissions.map(s => ({
          id: s.id, studentName: s.user.name, assignmentTitle: s.assignment.title,
          assignmentType: s.assignment.type, submittedAt: s.submittedAt, score: s.score,
        })),
      },
    });
  } catch (error) {
    next(error);
  }
});

router.get('/monitoring/:studentId/resources', authenticate, requireRole('GURU', 'SUPERADMIN'), async (req: Request, res: Response, next: NextFunction) => {
  try {
    const student = await prisma.user.findUnique({
      where: { id: req.params.studentId },
      select: { id: true, name: true, email: true },
    });
    if (!student) {
      res.status(404).json({ success: false, message: 'Siswa tidak ditemukan' });
      return;
    }

    res.json({
      success: true,
      data: {
        ...student,
        resources: { storageUsed: 0, storageTotal: 5, instancesActive: 0, instancesMax: 3, containersActive: 0, containersMax: 2 },
        recentActivity: [],
      },
    });
  } catch (error) {
    next(error);
  }
});

router.post('/monitoring/resources/:resourceId/terminate', authenticate, requireRole('GURU', 'SUPERADMIN'), async (req: Request, res: Response, next: NextFunction) => {
  try {
    res.json({ success: true, message: 'Resource berhasil dihentikan' });
  } catch (error) {
    next(error);
  }
});

router.post('/monitoring/notify', authenticate, requireRole('GURU', 'SUPERADMIN'), async (req: Request, res: Response, next: NextFunction) => {
  try {
    const { studentId, message } = req.body;
    if (!studentId || !message) {
      res.status(400).json({ success: false, message: 'studentId dan message harus diisi' });
      return;
    }
    const notification = await prisma.notification.create({
      data: {
        userId: studentId,
        title: 'Peringatan dari Guru',
        message,
      },
    });
    res.json({ success: true, data: notification, message: 'Notifikasi berhasil dikirim' });
  } catch (error) {
    next(error);
  }
});

router.get('/reports', authenticate, requireRole('GURU', 'SUPERADMIN'), async (req: Request, res: Response, next: NextFunction) => {
  try {
    const [totalStudents, totalClasses, totalModules, totalAssignments, classStats, progressData, activities, difficultAssignments, pasteData] = await Promise.all([
      prisma.user.count({ where: { role: 'SISWA' } }),
      prisma.class.count(),
      prisma.module.count(),
      prisma.assignment.count(),
      prisma.class.findMany({
        select: {
          id: true, name: true,
          _count: { select: { members: true, assignments: true } },
        },
      }),
      prisma.studentProgress.groupBy({ by: ['status'], _count: true }),
      prisma.submission.findMany({
        take: 10,
        orderBy: { submittedAt: 'desc' },
        include: {
          user: { select: { name: true, email: true } },
          assignment: { select: { title: true } },
        },
      }),
      prisma.assignment.findMany({
        select: {
          id: true, title: true,
          _count: { select: { submissions: true } },
          submissions: { select: { score: true } },
        },
      }),
      prisma.pasteAttempt.groupBy({ by: ['userId'], _count: true }),
    ]);

    const submissions = await prisma.submission.findMany({
      select: { score: true, status: true, assignmentId: true, userId: true },
    });
    const gradedSubmissions = submissions.filter(s => s.score !== null);
    const avgScore = gradedSubmissions.length > 0
      ? Math.round(gradedSubmissions.reduce((sum, s) => sum + (s.score ?? 0), 0) / gradedSubmissions.length)
      : 0;
    const completionRate = submissions.length > 0
      ? Math.round((gradedSubmissions.length / submissions.length) * 100)
      : 0;
    const passRate = gradedSubmissions.filter(s => (s.score ?? 0) >= 60).length;
    const passRatePct = gradedSubmissions.length > 0 ? Math.round((passRate / gradedSubmissions.length) * 100) : 0;

    const progressModuleData = progressData.map(p => ({ name: p.status, value: p._count }));
    const progressPieData = progressData.map(p => ({ name: p.status === 'COMPLETED' ? 'Selesai' : p.status === 'IN_PROGRESS' ? 'Sedang Mengerjakan' : 'Belum Dimulai', value: p._count }));

    const studentIds = [...new Set(submissions.map(s => s.userId))];
    const studentProgress = await prisma.user.findMany({
      where: { id: { in: studentIds }, role: 'SISWA' },
      select: { id: true, name: true, email: true, _count: { select: { submissions: true, progress: { where: { status: 'COMPLETED' } } } } },
    });

    const activityData = activities.map(s => ({
      id: s.id, student: s.user.name, email: s.user.email,
      action: 'mengumpulkan', target: s.assignment.title,
      time: `${Math.floor((Date.now() - s.submittedAt.getTime()) / 60000)} menit lalu`,
    }));

    const avgCompletionTime = submissions.length > 0
      ? Math.round(gradedSubmissions.reduce((sum, s) => sum + (s.score ?? 0), 0) / gradedSubmissions.length)
      : 0;

    const userSubmissionCounts: Record<string, number> = {};
    submissions.forEach(s => { userSubmissionCounts[s.userId] = (userSubmissionCounts[s.userId] || 0) + 1; });
    const mostActiveStudents = Object.entries(userSubmissionCounts)
      .sort(([, a], [, b]) => b - a).slice(0, 5)
      .map(([userId, count]) => {
        const u = studentProgress.find(sp => sp.id === userId);
        return { id: userId, name: u?.name || 'Unknown', count };
      });

    const difficultAssignmentsData = difficultAssignments
      .map(a => {
        const scores = a.submissions.filter((s): s is typeof s & { score: number } => s.score != null).map(s => s.score);
        const avg = scores.length ? Math.round(scores.reduce((sum, s) => sum + s, 0) / scores.length) : 0;
        return { id: a.id, title: a.title, totalSubmissions: a._count.submissions, averageScore: avg };
      })
      .sort((a, b) => a.averageScore - b.averageScore).slice(0, 5);

    const hintAgg = await prisma.submission.groupBy({
      by: ['userId'],
      _sum: { hintUsed: true },
      orderBy: { _sum: { hintUsed: 'desc' } },
      take: 5,
    });
    const hintUserIds = hintAgg.map(h => h.userId);
    const hintUsers = hintUserIds.length ? await prisma.user.findMany({ where: { id: { in: hintUserIds } }, select: { id: true, name: true } }) : [];
    const frequentHintStudentsData = hintAgg.map(h => ({
      id: h.userId, name: hintUsers.find(u => u.id === h.userId)?.name || 'Unknown', count: h._sum.hintUsed ?? 0,
    }));

    const frequentPasteStudentsData = pasteData
      .sort((a, b) => b._count - a._count).slice(0, 5)
      .map(p => {
        const u = studentProgress.find(sp => sp.id === p.userId);
        return { id: p.userId, name: u?.name || 'Unknown', count: p._count };
      });

    res.json({
      success: true,
      data: {
        totalStudents, totalClasses, totalModules, totalAssignments,
        totalSubmissions: submissions.length,
        gradedSubmissions: gradedSubmissions.length,
        avgScore, completionRate, passRate: passRatePct,
        progressModuleData,
        progressPieData,
        studentProgress: studentProgress.map(sp => ({
          id: sp.id, name: sp.name, email: sp.email,
          submissions: sp._count.submissions,
          modulesCompleted: sp._count.progress,
        })),
        activityData,
        avgCompletionTime,
        mostActiveStudents,
        difficultAssignments: difficultAssignmentsData,
        frequentHintStudents: frequentHintStudentsData,
        frequentPasteStudents: frequentPasteStudentsData,
        classStats: classStats.map(c => ({
          name: c.name, students: c._count.members, assignments: c._count.assignments,
        })),
      },
    });
  } catch (error) {
    next(error);
  }
});

router.get('/reports/export', authenticate, requireRole('GURU', 'SUPERADMIN'), async (req: Request, res: Response, next: NextFunction) => {
  try {
    const students = await prisma.user.findMany({
      where: { role: "SISWA" },
      select: { name: true, email: true, submissions: { select: { score: true } } }
    });

    let csv = "Nama,Email,Rata-Rata Nilai\n";
    students.forEach((s: any) => {
      const scores = s.submissions?.filter((sub: any) => sub.score != null).map((sub: any) => sub.score) || [];
      const avg = scores.length ? scores.reduce((a: number, b: number) => a + b, 0) / scores.length : 0;
      csv += `${s.name},${s.email},${avg.toFixed(1)}\n`;
    });

    res.setHeader("Content-Type", "text/csv");
    res.setHeader("Content-Disposition", "attachment; filename=laporan-siswa.csv");
    res.send(csv);
  } catch (error) {
    res.status(500).json({ message: "Gagal mengekspor laporan" });
  }
});

// Users
router.get('/users', authenticate, requireRole('GURU', 'SUPERADMIN'), userController.listUsers);
router.post('/users', authenticate, requireRole('GURU', 'SUPERADMIN'), userController.createUser);
router.get('/users/export', authenticate, requireRole('GURU', 'SUPERADMIN'), userController.exportExcel);
router.post('/users/import', authenticate, requireRole('GURU', 'SUPERADMIN'), userController.importCsv);
router.get('/users/:id', authenticate, requireRole('GURU', 'SUPERADMIN'), userController.getUser);
router.put('/users/:id', authenticate, requireRole('GURU', 'SUPERADMIN'), userController.updateUser);
router.delete('/users/:id', authenticate, requireRole('GURU', 'SUPERADMIN'), userController.deleteUser);
router.post('/users/:id/reset-password', authenticate, requireRole('GURU', 'SUPERADMIN'), userController.resetPassword);

// Classes
router.get('/classes', authenticate, requireRole('GURU', 'SUPERADMIN'), classController.listClasses);
router.post('/classes', authenticate, requireRole('GURU', 'SUPERADMIN'), classController.createClass);
router.get('/classes/teachers', authenticate, requireRole('GURU', 'SUPERADMIN'), classController.listTeachers);
router.get('/classes/:id', authenticate, requireRole('GURU', 'SUPERADMIN'), classController.getClass);
router.get('/classes/:id/students', authenticate, requireRole('GURU', 'SUPERADMIN'), classController.getMembers);
router.put('/classes/:id', authenticate, requireRole('GURU', 'SUPERADMIN'), classController.updateClass);
router.delete('/classes/:id', authenticate, requireRole('GURU', 'SUPERADMIN'), classController.deleteClass);
router.delete('/classes/:classId/students/:studentId', authenticate, requireRole('GURU', 'SUPERADMIN'), classController.removeMember);

// Modules
router.get('/modules', authenticate, requireRole('GURU', 'SUPERADMIN'), moduleController.listModules);
router.post('/modules', authenticate, requireRole('GURU', 'SUPERADMIN'), moduleController.createModule);
router.get('/modules/:id', authenticate, requireRole('GURU', 'SUPERADMIN'), moduleController.getModule);
router.put('/modules/:id', authenticate, requireRole('GURU', 'SUPERADMIN'), moduleController.updateModule);
router.delete('/modules/:id', authenticate, requireRole('GURU', 'SUPERADMIN'), moduleController.deleteModule);
router.post('/modules/:id/publish', authenticate, requireRole('GURU', 'SUPERADMIN'), moduleController.togglePublish);

// Assignments
router.get('/assignments', authenticate, requireRole('GURU', 'SUPERADMIN'), assignmentController.listAssignments);
router.post('/assignments', authenticate, requireRole('GURU', 'SUPERADMIN'), upload.single('baseFile'), assignmentController.createAssignment);
router.get('/assignments/:id', authenticate, requireRole('GURU', 'SUPERADMIN'), assignmentController.getAssignment);
router.put('/assignments/:id', authenticate, requireRole('GURU', 'SUPERADMIN'), upload.single('baseFile'), assignmentController.updateAssignment);
router.delete('/assignments/:id', authenticate, requireRole('GURU', 'SUPERADMIN'), assignmentController.deleteAssignment);
router.get('/assignments/:assignmentId/submissions', authenticate, requireRole('GURU', 'SUPERADMIN'), assignmentController.getSubmissions);
router.put('/assignments/submissions/:submissionId/grade', authenticate, requireRole('GURU', 'SUPERADMIN'), assignmentController.gradeSubmission);
router.get('/assignments/:assignmentId/grades/export', authenticate, requireRole('GURU', 'SUPERADMIN'), assignmentController.exportGrades);

export default router;
