# Student Pages Integration Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use subagent-driven-development or executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax.

**Goal:** Fix and integrate all student pages (classes detail, assignments, modules, dashboard) to use real database data shared across roles.

**Architecture:** Backend Express routes feed real Prisma data to frontend Next.js pages. Student role endpoints filter by class membership and include submission/progress status. Frontend pages consume real API data instead of hardcoded values.

**Tech Stack:** Express + Prisma + PostgreSQL (backend), Next.js 14 App Router + Zustand + Tailwind (frontend)

---

### Task 1: Backend - Create `/api/classes/:id/student` endpoint

**Files:**
- Modify: `backend/src/routes/student.route.ts` (add route)
- No controller file — follow existing pattern of inline handlers in student.route.ts

- [ ] **Step 1: Add student class detail endpoint**

Add to `backend/src/routes/student.route.ts` after the dashboard route:

```typescript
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
```

- [ ] **Step 2: Verify imports are correct**

The file already has: `import { NotFoundError } from '../utils/errors.js';`
Need to also import `AppError`:
```typescript
import { NotFoundError, AppError } from '../utils/errors.js';
```

---

### Task 2: Frontend - Halaman Detail Kelas

**Files:**
- Rewrite: `frontend/src/app/student/classes/[id]/page.tsx`

- [ ] **Step 1: Write full class detail page**

```tsx
"use client";

import { useEffect, useState, useCallback } from "react";
import { useRouter, useParams } from "next/navigation";
import Link from "next/link";
import { useAuthStore } from "@/stores/authStore";
import { Toast, showToast, type ToastType } from "@/components/shared/Toast";
import { cn } from "@/lib/utils";
import {
  ArrowLeft, School, Users, BookOpen, FileText, ChevronRight,
  AlertCircle, RefreshCw, Loader2, CheckCircle, Clock, AlertTriangle,
  Zap, User, Hash, BarChart3, Layers,
} from "lucide-react";

const API_URL = process.env.NEXT_PUBLIC_API_URL || "http://localhost:3000";

interface Teacher {
  id: string; name: string; email: string; avatar?: string | null;
}

interface Member {
  id: string; name: string; email: string; avatar?: string | null;
}

interface AssignmentItem {
  id: string; title: string; description?: string | null;
  type: "ESSAY" | "MULTIPLE_CHOICE" | "PRACTICE" | "AWS_SERVICE";
  points: number; deadline?: string | null; timeLimit?: number | null;
  status: "pending" | "submitted" | "completed" | "late";
  score: number | null; submissionId: string | null;
}

interface ModuleItem {
  id: string; title: string; description?: string | null;
  level: number; order: number; assignmentCount: number;
  status: "NOT_STARTED" | "IN_PROGRESS" | "COMPLETED";
  progress: number;
}

interface ClassDetail {
  id: string; name: string; code: string; description?: string | null;
  teacher: Teacher; memberCount: number; members: Member[];
  assignments: AssignmentItem[]; modules: ModuleItem[];
  completedAssignments: number; totalAssignments: number;
}

type Tab = "assignments" | "modules" | "members";

const TYPE_BADGES: Record<string, { label: string; color: string }> = {
  PRACTICE: { label: "Praktik", color: "bg-blue-50 text-blue-600 border-blue-200" },
  AWS_SERVICE: { label: "Layanan AWS", color: "bg-purple-50 text-purple-600 border-purple-200" },
  ESSAY: { label: "Esai", color: "bg-green-50 text-green-600 border-green-200" },
  MULTIPLE_CHOICE: { label: "Pilihan Ganda", color: "bg-yellow-50 text-yellow-600 border-yellow-200" },
};

export default function StudentClassDetailPage() {
  const router = useRouter();
  const params = useParams();
  const { user, token, isAuthenticated } = useAuthStore();
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [toast, setToast] = useState<{ message: string; type: ToastType } | null>(null);
  const [classData, setClassData] = useState<ClassDetail | null>(null);
  const [activeTab, setActiveTab] = useState<Tab>("assignments");

  const fetchClassDetail = useCallback(async () => {
    if (!token || !params.id) return;
    setLoading(true);
    setError(null);
    try {
      const res = await fetch(`${API_URL}/api/student/classes/${params.id}`, {
        headers: { Authorization: `Bearer ${token}` },
      });
      if (!res.ok) {
        const json = await res.json();
        throw new Error(json.message || "Gagal memuat detail kelas");
      }
      const json = await res.json();
      setClassData(json.data);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Terjadi kesalahan");
    } finally {
      setLoading(false);
    }
  }, [token, params.id]);

  useEffect(() => {
    if (!isAuthenticated || !token) {
      router.push("/login");
      return;
    }
    fetchClassDetail();
  }, [isAuthenticated, token, router, fetchClassDetail]);

  if (!isAuthenticated || !token) return null;

  const getAssignmentsByStatus = () => {
    if (!classData) return [];
    const now = Date.now();
    return classData.assignments.map((a) => {
      if (a.status === "completed" || a.status === "submitted") return a;
      const deadline = a.deadline ? new Date(a.deadline).getTime() : null;
      if (deadline && deadline < now) return { ...a, status: "late" as const };
      return a;
    });
  };

  return (
    <div className="max-w-5xl mx-auto space-y-6">
      {toast && <Toast message={toast.message} type={toast.type} onClose={() => setToast(null)} />}

      <div className="flex items-center gap-3">
        <Link href="/student/classes" className="p-2 hover:bg-gray-100 rounded-lg transition-colors">
          <ArrowLeft className="w-5 h-5 text-gray-500" />
        </Link>
        <div>
          <h1 className="text-2xl font-bold text-gray-900">{classData?.name ?? "Detail Kelas"}</h1>
          {classData && (
            <p className="text-gray-500 text-sm mt-0.5 flex items-center gap-2">
              <User className="w-3.5 h-3.5" />
              {classData.teacher.name}
              <span className="text-gray-300">|</span>
              <Hash className="w-3.5 h-3.5" />
              {classData.code}
            </p>
          )}
        </div>
      </div>

      {loading ? (
        <div className="space-y-4 animate-pulse">
          <div className="h-24 bg-gray-200 rounded-xl" />
          <div className="h-10 bg-gray-200 rounded-lg w-72" />
          <div className="h-64 bg-gray-200 rounded-xl" />
        </div>
      ) : error ? (
        <div className="flex flex-col items-center justify-center py-16 gap-4">
          <AlertCircle className="w-12 h-12 text-red-400" />
          <p className="text-gray-600">{error}</p>
          <button onClick={fetchClassDetail} className="flex items-center gap-2 px-6 py-3 bg-aws-orange text-white rounded-xl font-medium hover:bg-aws-orange/90">
            <RefreshCw className="w-4 h-4" />
            Coba Lagi
          </button>
        </div>
      ) : !classData ? null : (
        <>
          <div className="bg-white rounded-2xl border border-gray-200 p-6">
            <div className="flex items-center justify-between mb-4">
              <div className="flex items-center gap-4">
                <div className="p-3 bg-orange-50 rounded-xl">
                  <School className="w-6 h-6 text-aws-orange" />
                </div>
                <div>
                  <h2 className="text-lg font-semibold text-gray-900">{classData.name}</h2>
                  <p className="text-sm text-gray-500">{classData.description || "Tidak ada deskripsi"}</p>
                </div>
              </div>
              <div className="flex items-center gap-4 text-sm text-gray-500">
                <span className="flex items-center gap-1"><Users className="w-4 h-4" />{classData.memberCount} anggota</span>
                <span className="flex items-center gap-1"><BookOpen className="w-4 h-4" />{classData.modules.length} modul</span>
              </div>
            </div>
            <div className="p-4 bg-orange-50 rounded-xl">
              <div className="flex items-center justify-between text-sm mb-2">
                <span className="font-medium text-gray-700">Progress Tugas</span>
                <span className="font-medium text-aws-orange">{classData.completedAssignments}/{classData.totalAssignments}</span>
              </div>
              <div className="w-full h-2.5 bg-orange-100 rounded-full overflow-hidden">
                <div className="h-full bg-gradient-to-r from-aws-orange to-orange-400 rounded-full transition-all" style={{ width: `${classData.totalAssignments > 0 ? (classData.completedAssignments / classData.totalAssignments) * 100 : 0}%` }} />
              </div>
            </div>
          </div>

          <div className="flex gap-2 border-b border-gray-200 pb-0">
            {([
              { key: "assignments" as Tab, label: "Tugas", count: classData.assignments.length, icon: <FileText className="w-4 h-4" /> },
              { key: "modules" as Tab, label: "Modul", count: classData.modules.length, icon: <Layers className="w-4 h-4" /> },
              { key: "members" as Tab, label: "Anggota", count: classData.memberCount, icon: <Users className="w-4 h-4" /> },
            ]).map((tab) => (
              <button
                key={tab.key}
                onClick={() => setActiveTab(tab.key)}
                className={cn(
                  "flex items-center gap-2 px-4 py-3 text-sm font-medium border-b-2 transition-colors",
                  activeTab === tab.key
                    ? "border-aws-orange text-aws-orange"
                    : "border-transparent text-gray-500 hover:text-gray-700"
                )}
              >
                {tab.icon}
                {tab.label}
                <span className="text-xs bg-gray-100 px-1.5 py-0.5 rounded-full">{tab.count}</span>
              </button>
            ))}
          </div>

          {activeTab === "assignments" && (
            <div className="space-y-3">
              {getAssignmentsByStatus().length === 0 ? (
                <div className="bg-white rounded-xl border border-gray-200 p-12 text-center">
                  <FileText className="w-12 h-12 text-gray-300 mx-auto mb-3" />
                  <p className="text-gray-500">Belum ada tugas di kelas ini</p>
                </div>
              ) : (
                getAssignmentsByStatus().map((a) => {
                  const deadlineInfo = a.deadline
                    ? (() => {
                        const diff = new Date(a.deadline).getTime() - Date.now();
                        if (diff < 0) return { text: "Terlambat", urgent: true };
                        const hours = Math.floor(diff / 3600000);
                        if (hours < 1) return { text: "< 1 jam", urgent: true };
                        if (hours < 24) return { text: `${hours} jam`, urgent: true };
                        return { text: `${Math.floor(hours / 24)} hari`, urgent: false };
                      })()
                    : null;
                  const badge = TYPE_BADGES[a.type] || TYPE_BADGES.PRACTICE;

                  return (
                    <div key={a.id} className="bg-white rounded-xl border border-gray-200 p-5 hover:shadow-md transition-shadow">
                      <div className="flex items-start justify-between gap-4">
                        <div className="flex-1 min-w-0">
                          <div className="flex items-center gap-2 mb-1">
                            <span className={cn("inline-flex items-center px-2 py-0.5 rounded-full text-xs font-medium border", badge.color)}>{badge.label}</span>
                            {a.status === "late" && <span className="flex items-center gap-1 text-xs text-red-600"><AlertTriangle className="w-3 h-3" />Terlambat</span>}
                            {a.status === "submitted" && <span className="flex items-center gap-1 text-xs text-yellow-600"><Clock className="w-3 h-3" />Menunggu</span>}
                          </div>
                          <h3 className="font-semibold text-gray-900">{a.title}</h3>
                          <div className="flex flex-wrap items-center gap-3 mt-1 text-sm text-gray-500">
                            <span className="flex items-center gap-1"><Zap className="w-3.5 h-3.5 text-yellow-500" />{a.points} poin</span>
                            {deadlineInfo && (
                              <span className={cn("flex items-center gap-1", deadlineInfo.urgent ? "text-red-500" : "")}>
                                <Clock className="w-3.5 h-3.5" />{deadlineInfo.text}
                              </span>
                            )}
                            {a.timeLimit && <span><Clock className="w-3.5 h-3.5 inline" /> {a.timeLimit} menit</span>}
                          </div>
                        </div>
                        <div className="flex flex-col items-end gap-2 flex-shrink-0">
                          {a.status === "completed" ? (
                            <span className="flex items-center gap-1 text-green-600 text-sm font-medium">
                              <CheckCircle className="w-4 h-4" />Nilai: {a.score}
                            </span>
                          ) : a.status === "submitted" ? (
                            <span className="text-sm text-yellow-600 font-medium">Menunggu dinilai</span>
                          ) : null}
                          {a.status !== "completed" && (
                            <button
                              onClick={() => router.push(`/student/assignments?assignment=${a.id}`)}
                              className="flex items-center gap-1 px-4 py-2 bg-aws-orange text-white rounded-xl text-sm font-medium hover:bg-aws-orange/90"
                            >
                              {a.status === "submitted" ? "Lihat" : "Kerjakan"}
                              <ChevronRight className="w-3.5 h-3.5" />
                            </button>
                          )}
                        </div>
                      </div>
                    </div>
                  );
                })
              )}
            </div>
          )}

          {activeTab === "modules" && (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {classData.modules.length === 0 ? (
                <div className="col-span-full bg-white rounded-xl border border-gray-200 p-12 text-center">
                  <BookOpen className="w-12 h-12 text-gray-300 mx-auto mb-3" />
                  <p className="text-gray-500">Belum ada modul di kelas ini</p>
                </div>
              ) : (
                classData.modules.map((m) => (
                  <div key={m.id} className="bg-white rounded-xl border border-gray-200 p-5 hover:shadow-md transition-shadow">
                    <div className="flex items-start justify-between mb-3">
                      <div className="flex items-center gap-3">
                        <div className={cn("p-2 rounded-lg", m.status === "COMPLETED" ? "bg-green-50" : "bg-orange-50")}>
                          {m.status === "COMPLETED"
                            ? <CheckCircle className="w-5 h-5 text-green-500" />
                            : <BookOpen className="w-5 h-5 text-aws-orange" />
                          }
                        </div>
                        <div>
                          <h3 className="font-semibold text-gray-900 text-sm">{m.title}</h3>
                          <p className="text-xs text-gray-500">Level {m.level} • {m.assignmentCount} tugas</p>
                        </div>
                      </div>
                      {m.status === "COMPLETED" && (
                        <span className="px-2 py-0.5 bg-green-50 text-green-600 text-xs font-medium rounded-full">Selesai</span>
                      )}
                    </div>
                    <div className="flex items-center gap-2">
                      <div className="flex-1 h-1.5 bg-gray-100 rounded-full overflow-hidden">
                        <div className="h-full bg-gradient-to-r from-aws-orange to-orange-400 rounded-full transition-all" style={{ width: `${m.progress}%` }} />
                      </div>
                      <span className="text-xs text-gray-400">{m.progress}%</span>
                    </div>
                  </div>
                ))
              )}
            </div>
          )}

          {activeTab === "members" && (
            <div className="bg-white rounded-xl border border-gray-200 divide-y divide-gray-100">
              {classData.members.length === 0 ? (
                <div className="p-12 text-center text-gray-500">Belum ada anggota</div>
              ) : (
                classData.members.map((m) => (
                  <div key={m.id} className="flex items-center gap-3 p-4">
                    <div className="w-10 h-10 rounded-full bg-orange-100 flex items-center justify-center text-aws-orange font-semibold text-sm">
                      {m.name.charAt(0).toUpperCase()}
                    </div>
                    <div>
                      <p className="text-sm font-medium text-gray-900">{m.name}</p>
                      <p className="text-xs text-gray-400">{m.email}</p>
                    </div>
                  </div>
                ))
              )}
            </div>
          )}
        </>
      )}
    </div>
  );
}
```

---

### Task 3: Backend - Student Assignment endpoints

**Files:**
- Modify: `backend/src/routes/student.route.ts`

- [ ] **Step 1: Add `GET /api/student/assignments` endpoint**

Add before the profile routes:

```typescript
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
        _count: { select: { submissions: true } },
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
      else if (sub?.status === 'SUBMITTED') status = 'submitted';
      else if (sub?.status === 'LATE') status = 'late';
      else if (deadlinePassed && sub?.status !== 'GRADED') status = 'late';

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
```

- [ ] **Step 2: Add `POST /api/student/assignments/:id/submit` endpoint**

```typescript
router.post('/assignments/:id/submit', authenticate, async (req: Request, res: Response, next: NextFunction) => {
  try {
    const userId = req.user!.userId;
    const assignmentId = req.params.id;

    const assignment = await prisma.assignment.findUnique({
      where: { id: assignmentId },
    });
    if (!assignment) throw new NotFoundError('Tugas tidak ditemukan');

    const membership = await prisma.classMember.findUnique({
      where: { classId_userId: { classId: assignment.classId, userId } },
    });
    if (!membership) throw new AppError('Anda tidak terdaftar di kelas ini', 403);

    const existing = await prisma.submission.findUnique({
      where: { assignmentId_userId: { assignmentId, userId } },
    });

    let submission;
    if (existing) {
      submission = await prisma.submission.update({
        where: { id: existing.id },
        data: {
          status: 'SUBMITTED',
          attempts: existing.attempts + 1,
          submittedAt: new Date(),
        },
      });
    } else {
      submission = await prisma.submission.create({
        data: {
          assignmentId,
          userId,
          status: 'SUBMITTED',
          attempts: 1,
        },
      });
    }

    res.json({ success: true, data: submission, message: 'Tugas berhasil dikumpulkan' });
  } catch (error) {
    next(error);
  }
});
```

- [ ] **Step 3: Fix import for AppError**

Update import in student.route.ts:
```typescript
import { NotFoundError, AppError } from '../utils/errors.js';
```

---

### Task 4: Frontend - Halaman Tugas Siswa

**Files:**
- Rewrite: `frontend/src/app/student/assignments/page.tsx`

- [ ] **Step 1: Rewrite with real API integration**

```tsx
"use client";

import { useEffect, useState, useCallback } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { useAuthStore } from "@/stores/authStore";
import { Toast, showToast, type ToastType } from "@/components/shared/Toast";
import { cn } from "@/lib/utils";
import {
  FileText, Clock, AlertTriangle, CheckCircle, ChevronRight,
  Loader2, AlertCircle, RefreshCw, ArrowUpDown, Zap, BookOpen,
  X, Eye, Send,
} from "lucide-react";

const API_URL = process.env.NEXT_PUBLIC_API_URL || "http://localhost:3000";

interface Assignment {
  id: string;
  title: string;
  description?: string | null;
  type: "ESSAY" | "MULTIPLE_CHOICE" | "PRACTICE" | "AWS_SERVICE";
  points: number;
  deadline?: string | null;
  timeLimit?: number | null;
  status: "pending" | "submitted" | "completed" | "late";
  score?: number | null;
  submissionId?: string | null;
  attempts?: number;
  className?: string;
  moduleName?: string | null;
}

type FilterTab = "semua" | "belum" | "selesai" | "terlambat";
type SortBy = "deadline" | "points" | "status";

const TYPE_BADGES: Record<string, { label: string; color: string }> = {
  PRACTICE: { label: "Praktik", color: "bg-blue-50 text-blue-600 border-blue-200" },
  AWS_SERVICE: { label: "AWS Lab", color: "bg-purple-50 text-purple-600 border-purple-200" },
  ESSAY: { label: "Esai", color: "bg-green-50 text-green-600 border-green-200" },
  MULTIPLE_CHOICE: { label: "Pilihan Ganda", color: "bg-yellow-50 text-yellow-600 border-yellow-200" },
};

export default function StudentAssignmentsPage() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const { user, token, isAuthenticated } = useAuthStore();
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [toast, setToast] = useState<{ message: string; type: ToastType } | null>(null);
  const [assignments, setAssignments] = useState<Assignment[]>([]);
  const [activeTab, setActiveTab] = useState<FilterTab>("semua");
  const [sortBy, setSortBy] = useState<SortBy>("deadline");
  const [detailId, setDetailId] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (!isAuthenticated || !token) {
      router.push("/login");
      return;
    }
    fetchAssignments();
  }, [isAuthenticated, token, router]);

  useEffect(() => {
    const aid = searchParams.get("assignment");
    if (aid && assignments.length > 0) {
      setDetailId(aid);
    }
  }, [searchParams, assignments]);

  const fetchAssignments = useCallback(async () => {
    if (!token) return;
    setLoading(true);
    setError(null);
    try {
      const res = await fetch(`${API_URL}/api/student/assignments`, {
        headers: { Authorization: `Bearer ${token}` },
      });
      if (!res.ok) throw new Error("Gagal memuat tugas");
      const json = await res.json();
      setAssignments(json.data || []);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Terjadi kesalahan");
    } finally {
      setLoading(false);
    }
  }, [token]);

  const handleSubmit = async (assignmentId: string) => {
    if (!token) return;
    setSubmitting(true);
    try {
      const res = await fetch(`${API_URL}/api/student/assignments/${assignmentId}/submit`, {
        method: "POST",
        headers: { Authorization: `Bearer ${token}` },
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.message || "Gagal mengumpulkan");
      showToast(setToast, "Tugas berhasil dikumpulkan!", "success");
      setDetailId(null);
      fetchAssignments();
    } catch (e) {
      showToast(setToast, e instanceof Error ? e.message : "Gagal mengumpulkan", "error");
    } finally {
      setSubmitting(false);
    }
  };

  const getDeadlineInfo = (deadline: string | null | undefined) => {
    if (!deadline) return null;
    const diff = new Date(deadline).getTime() - Date.now();
    const hours = Math.floor(diff / 3600000);
    const days = Math.floor(hours / 24);
    if (diff < 0) return { text: "Terlambat", urgent: true, late: true };
    if (hours < 1) return { text: "< 1 jam", urgent: true, late: false };
    if (hours < 24) return { text: `${hours} jam`, urgent: true, late: false };
    return { text: `${days} hari`, urgent: false, late: false };
  };

  const getFilteredAndSorted = (): Assignment[] => {
    let filtered = [...assignments];
    switch (activeTab) {
      case "belum": filtered = filtered.filter((a) => a.status === "pending"); break;
      case "selesai": filtered = filtered.filter((a) => a.status === "completed"); break;
      case "terlambat": filtered = filtered.filter((a) => a.status === "late"); break;
    }
    filtered.sort((a, b) => {
      switch (sortBy) {
        case "deadline": return new Date(a.deadline || 0).getTime() - new Date(b.deadline || 0).getTime();
        case "points": return b.points - a.points;
        case "status": { const order = { pending: 0, late: 1, submitted: 2, completed: 3 }; return order[a.status] - order[b.status]; }
        default: return 0;
      }
    });
    return filtered;
  };

  if (!isAuthenticated || !token) return null;

  const tabs: { key: FilterTab; label: string; count: number }[] = [
    { key: "semua", label: "Semua", count: assignments.length },
    { key: "belum", label: "Belum", count: assignments.filter((a) => a.status === "pending").length },
    { key: "selesai", label: "Selesai", count: assignments.filter((a) => a.status === "completed").length },
    { key: "terlambat", label: "Terlambat", count: assignments.filter((a) => a.status === "late").length },
  ];

  const displayedAssignments = getFilteredAndSorted();
  const detailAssignment = detailId ? assignments.find((a) => a.id === detailId) : null;

  return (
    <div className="max-w-5xl mx-auto space-y-8">
      {toast && <Toast message={toast.message} type={toast.type} onClose={() => setToast(null)} />}

      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-gray-900">Tugas</h1>
          <p className="text-gray-500 mt-1">Kerjakan tugas dan kumpulkan tepat waktu</p>
        </div>
        <div className="flex items-center gap-2">
          <ArrowUpDown className="w-4 h-4 text-gray-400" />
          <select value={sortBy} onChange={(e) => setSortBy(e.target.value as SortBy)}
            className="bg-white border border-gray-200 rounded-xl px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-aws-orange">
            <option value="deadline">Deadline</option>
            <option value="points">Poin</option>
            <option value="status">Status</option>
          </select>
        </div>
      </div>

      <div className="flex flex-wrap gap-2">
        {tabs.map((tab) => (
          <button key={tab.key} onClick={() => setActiveTab(tab.key)}
            className={cn("px-4 py-2 rounded-xl text-sm font-medium transition-colors",
              activeTab === tab.key ? "bg-aws-orange text-white" : "bg-white text-gray-600 border border-gray-200 hover:bg-gray-50"
            )}>{tab.label} ({tab.count})</button>
        ))}
      </div>

      {loading ? (
        <div className="space-y-4 animate-pulse">
          {[1, 2, 3, 4].map((i) => (<div key={i} className="h-28 bg-gray-200 rounded-xl" />))}
        </div>
      ) : error ? (
        <div className="flex flex-col items-center justify-center py-16 gap-4">
          <AlertCircle className="w-12 h-12 text-red-400" />
          <p className="text-gray-600">{error}</p>
          <button onClick={fetchAssignments} className="flex items-center gap-2 px-6 py-3 bg-aws-orange text-white rounded-xl font-medium hover:bg-aws-orange/90">
            <RefreshCw className="w-4 h-4" />Coba Lagi
          </button>
        </div>
      ) : displayedAssignments.length === 0 ? (
        <div className="bg-white rounded-2xl border border-gray-200 p-12 text-center">
          <FileText className="w-16 h-16 text-gray-300 mx-auto mb-4" />
          <h3 className="text-lg font-semibold text-gray-700 mb-2">Belum Ada Tugas</h3>
          <p className="text-gray-500">Tidak ada tugas dengan filter ini.</p>
        </div>
      ) : (
        <div className="space-y-3">
          {displayedAssignments.map((assignment) => {
            const deadlineInfo = getDeadlineInfo(assignment.deadline);
            const badge = TYPE_BADGES[assignment.type] || TYPE_BADGES.PRACTICE;
            return (
              <div key={assignment.id} className="bg-white rounded-xl border border-gray-200 p-5 hover:shadow-md transition-shadow">
                <div className="flex items-start justify-between gap-4">
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center gap-2 mb-1">
                      <span className={cn("inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-xs font-medium border", badge.color)}>{badge.label}</span>
                      {assignment.status === "late" && <span className="flex items-center gap-1 text-xs text-red-600 font-medium"><AlertTriangle className="w-3 h-3" />Terlambat</span>}
                      {assignment.status === "submitted" && <span className="flex items-center gap-1 text-xs text-yellow-600 font-medium"><Clock className="w-3 h-3" />Menunggu</span>}
                      {assignment.className && <span className="text-xs text-gray-400">{assignment.className}</span>}
                    </div>
                    <h3 className="text-base font-semibold text-gray-900 mb-1">{assignment.title}</h3>
                    <div className="flex flex-wrap items-center gap-4 text-sm text-gray-500">
                      <span className="flex items-center gap-1"><Zap className="w-3.5 h-3.5 text-yellow-500" />{assignment.points} poin</span>
                      {assignment.deadline && deadlineInfo && (
                        <span className={cn("flex items-center gap-1", deadlineInfo.urgent ? "text-red-500 font-medium" : "")}>
                          <Clock className="w-3.5 h-3.5" />{deadlineInfo.text}
                        </span>
                      )}
                      {assignment.timeLimit && (
                        <span><Clock className="w-3.5 h-3.5 inline" /> {assignment.timeLimit} menit</span>
                      )}
                    </div>
                  </div>
                  <div className="flex flex-col items-end gap-2 flex-shrink-0">
                    {assignment.status === "completed" ? (
                      <span className="flex items-center gap-1 text-green-600 text-sm font-medium"><CheckCircle className="w-4 h-4" />Nilai: {assignment.score}</span>
                    ) : assignment.status === "submitted" ? (
                      <span className="text-sm text-yellow-600 font-medium">Menunggu</span>
                    ) : null}
                    <div className="flex gap-2">
                      <button onClick={() => setDetailId(assignment.id)}
                        className="flex items-center gap-1 px-3 py-2 border border-gray-200 text-gray-600 rounded-xl text-sm font-medium hover:bg-gray-50">
                        <Eye className="w-3.5 h-3.5" />Detail
                      </button>
                      {assignment.status !== "completed" && (
                        <button onClick={() => handleSubmit(assignment.id)}
                          disabled={submitting}
                          className="flex items-center gap-1 px-4 py-2 bg-aws-orange text-white rounded-xl text-sm font-medium hover:bg-aws-orange/90 disabled:bg-gray-300">
                          {submitting ? <Loader2 className="w-4 h-4 animate-spin" /> : <Send className="w-3.5 h-3.5" />}
                          Kumpulkan
                        </button>
                      )}
                    </div>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {detailAssignment && (
        <div className="fixed inset-0 z-50 flex items-start justify-center pt-10 pb-10 overflow-y-auto">
          <div className="fixed inset-0 bg-black/40" onClick={() => setDetailId(null)} />
          <div className="relative bg-white rounded-xl shadow-xl border border-gray-200 p-6 w-full max-w-2xl mx-4">
            <div className="flex items-center justify-between mb-5">
              <h2 className="text-lg font-semibold text-gray-900">{detailAssignment.title}</h2>
              <button onClick={() => setDetailId(null)} className="p-1 text-gray-400 hover:text-gray-600"><X className="w-5 h-5" /></button>
            </div>
            <div className="space-y-4">
              <div>
                <label className="text-sm font-medium text-gray-700">Deskripsi</label>
                <p className="text-sm text-gray-600 mt-1">{detailAssignment.description || "Tidak ada deskripsi"}</p>
              </div>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-4 text-sm">
                <div className="p-3 bg-gray-50 rounded-lg">
                  <p className="text-gray-500">Tipe</p>
                  <p className="font-medium">{TYPE_BADGES[detailAssignment.type]?.label || detailAssignment.type}</p>
                </div>
                <div className="p-3 bg-gray-50 rounded-lg">
                  <p className="text-gray-500">Poin</p>
                  <p className="font-medium">{detailAssignment.points}</p>
                </div>
                {detailAssignment.deadline && (
                  <div className="p-3 bg-gray-50 rounded-lg">
                    <p className="text-gray-500">Deadline</p>
                    <p className="font-medium">{new Date(detailAssignment.deadline).toLocaleDateString("id-ID", { dateStyle: "long" })}</p>
                  </div>
                )}
                {detailAssignment.timeLimit && (
                  <div className="p-3 bg-gray-50 rounded-lg">
                    <p className="text-gray-500">Batas Waktu</p>
                    <p className="font-medium">{detailAssignment.timeLimit} menit</p>
                  </div>
                )}
              </div>
              {detailAssignment.className && (
                <div className="text-sm text-gray-500">Kelas: {detailAssignment.className}</div>
              )}
              {detailAssignment.status === "completed" && detailAssignment.score !== null && (
                <div className="p-4 bg-green-50 rounded-xl text-center">
                  <p className="text-lg font-bold text-green-700">Nilai: {detailAssignment.score}</p>
                  <p className="text-sm text-green-600">Tugas sudah dinilai</p>
                </div>
              )}
              {detailAssignment.status === "submitted" && (
                <div className="p-4 bg-yellow-50 rounded-xl text-center">
                  <p className="text-sm font-medium text-yellow-700">Tugas sudah dikumpulkan, menunggu penilaian</p>
                </div>
              )}
            </div>
            <div className="flex justify-end gap-3 mt-6 pt-4 border-t border-gray-100">
              <button onClick={() => setDetailId(null)} className="px-4 py-2 text-sm text-gray-700 border border-gray-300 rounded-lg hover:bg-gray-50">
                Tutup
              </button>
              {detailAssignment.status === "pending" && (
                <button onClick={() => { setDetailId(null); handleSubmit(detailAssignment.id); }}
                  disabled={submitting}
                  className="flex items-center gap-2 px-4 py-2 text-sm text-white bg-aws-orange rounded-lg hover:bg-aws-orange/90 disabled:bg-gray-300">
                  {submitting ? <Loader2 className="w-4 h-4 animate-spin" /> : <Send className="w-4 h-4" />}
                  Kumpulkan Tugas
                </button>
              )}
              {detailAssignment.status === "late" && (
                <button onClick={() => { setDetailId(null); handleSubmit(detailAssignment.id); }}
                  disabled={submitting}
                  className="flex items-center gap-2 px-4 py-2 text-sm text-white bg-red-500 rounded-lg hover:bg-red-600 disabled:bg-gray-300">
                  {submitting ? <Loader2 className="w-4 h-4 animate-spin" /> : <Send className="w-4 h-4" />}
                  Kumpulkan (Terlambat)
                </button>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
```

---

### Task 5: Backend - Student Modules endpoint

**Files:**
- Modify: `backend/src/routes/student.route.ts`

- [ ] **Step 1: Add `GET /api/student/modules` endpoint**

```typescript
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
      classId: classId ? (classId as string) : { in: classIds },
      isPublished: true,
    };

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
```

---

### Task 6: Frontend - Halaman Modul Siswa

**Files:**
- Rewrite: `frontend/src/app/student/modules/page.tsx`

- [ ] **Step 1: Rewrite with real data from API**

```tsx
"use client";

import { useEffect, useState, useCallback } from "react";
import { useRouter } from "next/navigation";
import { useAuthStore } from "@/stores/authStore";
import { Toast, showToast, type ToastType } from "@/components/shared/Toast";
import { cn } from "@/lib/utils";
import {
  BookOpen, Lock, CheckCircle, ChevronRight, Loader2,
  AlertCircle, RefreshCw, Layers, Filter,
} from "lucide-react";

const API_URL = process.env.NEXT_PUBLIC_API_URL || "http://localhost:3000";

interface ModuleItem {
  id: string;
  title: string;
  description?: string | null;
  level: number;
  order: number;
  assignmentCount: number;
  className?: string | null;
  status: "NOT_STARTED" | "IN_PROGRESS" | "COMPLETED";
  progress: number;
  locked: boolean;
  prerequisiteTitle?: string | null;
}

interface ClassOption {
  id: string;
  name: string;
}

export default function StudentModulesPage() {
  const router = useRouter();
  const { user, token, isAuthenticated } = useAuthStore();
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [toast, setToast] = useState<{ message: string; type: ToastType } | null>(null);
  const [modules, setModules] = useState<ModuleItem[]>([]);
  const [classes, setClasses] = useState<ClassOption[]>([]);
  const [selectedClass, setSelectedClass] = useState<string>("");

  useEffect(() => {
    if (!isAuthenticated || !token) {
      router.push("/login");
      return;
    }
    fetchModules();
    fetchClasses();
  }, [isAuthenticated, token, router]);

  const fetchModules = useCallback(async () => {
    if (!token) return;
    setLoading(true);
    setError(null);
    try {
      const url = selectedClass
        ? `${API_URL}/api/student/modules?classId=${selectedClass}`
        : `${API_URL}/api/student/modules`;
      const res = await fetch(url, {
        headers: { Authorization: `Bearer ${token}` },
      });
      if (!res.ok) throw new Error("Gagal memuat modul");
      const json = await res.json();
      setModules(json.data || []);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Terjadi kesalahan");
    } finally {
      setLoading(false);
    }
  }, [token, selectedClass]);

  const fetchClasses = useCallback(async () => {
    if (!token) return;
    try {
      const res = await fetch(`${API_URL}/api/classes/my`, {
        headers: { Authorization: `Bearer ${token}` },
      });
      if (res.ok) {
        const json = await res.json();
        const raw = json.data?.classes ?? json.data ?? json.classes ?? [];
        const list = Array.isArray(raw) ? raw : [];
        setClasses(list);
        if (list.length > 0 && !selectedClass) setSelectedClass(list[0].id);
      }
    } catch {}
  }, [token]);

  const getLevels = (): { level: number; modules: ModuleItem[] }[] => {
    const levelMap = new Map<number, ModuleItem[]>();
    modules.forEach((m) => {
      if (!levelMap.has(m.level)) levelMap.set(m.level, []);
      levelMap.get(m.level)!.push(m);
    });
    return Array.from(levelMap.entries())
      .sort(([a], [b]) => a - b)
      .map(([level, mods]) => ({ level, modules: mods }));
  };

  if (!isAuthenticated || !token) return null;

  return (
    <div className="max-w-5xl mx-auto space-y-8">
      {toast && <Toast message={toast.message} type={toast.type} onClose={() => setToast(null)} />}

      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-gray-900">Modul Belajar</h1>
          <p className="text-gray-500 mt-1">Pelajari materi langkah demi langkah</p>
        </div>
        {classes.length > 0 && (
          <div className="flex items-center gap-2">
            <Filter className="w-4 h-4 text-gray-400" />
            <select value={selectedClass} onChange={(e) => setSelectedClass(e.target.value)}
              className="bg-white border border-gray-200 rounded-xl px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-aws-orange">
              <option value="">Semua Kelas</option>
              {classes.map((c) => (<option key={c.id} value={c.id}>{c.name}</option>))}
            </select>
          </div>
        )}
      </div>

      {loading ? (
        <div className="space-y-6 animate-pulse">
          {[1, 2, 3].map((level) => (
            <div key={level}>
              <div className="h-6 w-48 bg-gray-200 rounded-lg mb-4" />
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div className="h-28 bg-gray-200 rounded-xl" />
                <div className="h-28 bg-gray-200 rounded-xl" />
              </div>
            </div>
          ))}
        </div>
      ) : error ? (
        <div className="flex flex-col items-center justify-center py-16 gap-4">
          <AlertCircle className="w-12 h-12 text-red-400" />
          <p className="text-gray-600">{error}</p>
          <button onClick={fetchModules} className="flex items-center gap-2 px-6 py-3 bg-aws-orange text-white rounded-xl font-medium hover:bg-aws-orange/90">
            <RefreshCw className="w-4 h-4" />Coba Lagi
          </button>
        </div>
      ) : modules.length === 0 ? (
        <div className="bg-white rounded-2xl border border-gray-200 p-12 text-center">
          <BookOpen className="w-16 h-16 text-gray-300 mx-auto mb-4" />
          <h3 className="text-lg font-semibold text-gray-700 mb-2">Belum Ada Modul</h3>
          <p className="text-gray-500">Modul akan muncul setelah gurumu menambahkan materi.</p>
        </div>
      ) : (
        <div className="space-y-8">
          {getLevels().map(({ level, modules: levelMods }) => (
            <div key={level}>
              <div className="flex items-center gap-3 mb-4">
                <div className="p-2 bg-orange-50 rounded-lg">
                  <Layers className="w-5 h-5 text-aws-orange" />
                </div>
                <div>
                  <h2 className="text-lg font-semibold text-gray-900">Level {level}</h2>
                  <p className="text-xs text-gray-400">{levelMods.length} modul</p>
                </div>
              </div>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {levelMods.map((mod) => (
                  <div key={mod.id}
                    className={cn(
                      "relative bg-white rounded-xl border p-5 transition-all",
                      mod.locked ? "border-gray-200 opacity-60" : "border-gray-200 hover:border-aws-orange/30 hover:shadow-md"
                    )}>
                    {mod.locked && (
                      <div className="absolute inset-0 rounded-xl bg-white/60 flex items-center justify-center z-10">
                        <div className="text-center">
                          <Lock className="w-6 h-6 text-gray-400 mx-auto mb-1" />
                          <p className="text-xs text-gray-400">Selesaikan "{mod.prerequisiteTitle}" dulu</p>
                        </div>
                      </div>
                    )}
                    <div className="flex items-start justify-between mb-3">
                      <div className="flex items-center gap-3">
                        <div className={cn("p-2 rounded-lg", mod.status === "COMPLETED" ? "bg-green-50" : "bg-orange-50")}>
                          {mod.status === "COMPLETED" ? (
                            <CheckCircle className="w-5 h-5 text-green-500" />
                          ) : (
                            <BookOpen className="w-5 h-5 text-aws-orange" />
                          )}
                        </div>
                        <div>
                          <h3 className="text-sm font-semibold text-gray-900">{mod.title}</h3>
                          <p className="text-xs text-gray-500 mt-0.5 line-clamp-1">{mod.description}</p>
                        </div>
                      </div>
                      {mod.status === "COMPLETED" && (
                        <span className="px-2 py-0.5 bg-green-50 text-green-600 text-xs font-medium rounded-full">Selesai</span>
                      )}
                    </div>
                    {mod.status !== "COMPLETED" && !mod.locked && (
                      <div className="flex items-center gap-2">
                        <div className="flex-1 h-1.5 bg-gray-100 rounded-full overflow-hidden">
                          <div className="h-full bg-gradient-to-r from-aws-orange to-orange-400 rounded-full transition-all"
                            style={{ width: `${mod.progress}%` }} />
                        </div>
                        <span className="text-xs text-gray-400">{mod.progress}%</span>
                      </div>
                    )}
                    {mod.className && !mod.locked && (
                      <p className="text-xs text-gray-400 mt-2">{mod.className}</p>
                    )}
                  </div>
                ))}
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
```

---

### Task 7: Backend - Fix Dashboard endpoint

**Files:**
- Modify: `backend/src/routes/student.route.ts`

- [ ] **Step 1: Fix dashboard to return real data**

Replace the existing dashboard handler:

```typescript
router.get('/dashboard', authenticate, async (req: Request, res: Response, next: NextFunction) => {
  try {
    const userId = req.user!.userId;

    const [submissions, progress, achievements, notifications, recentActivities] = await Promise.all([
      prisma.submission.findMany({
        where: { userId },
        include: { assignment: { select: { title: true, points: true } } },
      }),
      prisma.studentProgress.findMany({
        where: { userId },
        include: { module: { select: { id: true, title: true, level: true } } },
      }),
      prisma.achievement.findMany({
        where: { userId },
        orderBy: { earnedAt: 'desc' },
      }),
      prisma.notification.findMany({
        where: { userId, isRead: false },
        take: 5,
        orderBy: { createdAt: 'desc' },
      }),
      prisma.submission.findMany({
        where: { userId, status: { not: 'DRAFT' } },
        include: { assignment: { select: { title: true } } },
        orderBy: { submittedAt: 'desc' },
        take: 10,
      }),
    ]);

    const pendingTasks = submissions.filter(s => s.status === 'DRAFT' || s.status === 'SUBMITTED').length;
    const completedTasks = submissions.filter(s => s.status === 'GRADED').length;
    const graded = submissions.filter(s => s.score !== null);
    const avgScore = graded.length > 0
      ? Math.round(graded.reduce((sum, s) => sum + s.score!, 0) / graded.length)
      : 0;

    // Calculate streak: consecutive days with submissions
    const submittedDates = submissions
      .filter(s => s.submittedAt)
      .map(s => s.submittedAt.toISOString().split('T')[0])
      .filter((v, i, a) => a.indexOf(v) === i)
      .sort()
      .reverse();
    let streak = 0;
    const today = new Date().toISOString().split('T')[0];
    let checkDate = today;
    for (const date of submittedDates) {
      if (date === checkDate) {
        streak++;
        const d = new Date(checkDate);
        d.setDate(d.getDate() - 1);
        checkDate = d.toISOString().split('T')[0];
      } else if (date < checkDate) break;
    }

    const progressAreasMap = new Map<string, { level: number; modules: { name: string; progress: number }[] }>();
    progress.forEach(p => {
      const key = `Level ${p.module.level}`;
      if (!progressAreasMap.has(key)) {
        progressAreasMap.set(key, { level: p.module.level, modules: [] });
      }
      progressAreasMap.get(key)!.modules.push({
        name: p.module.title,
        progress: p.status === 'COMPLETED' ? 100 : p.status === 'IN_PROGRESS' ? 50 : 0,
      });
    });

    const progressAreas = Array.from(progressAreasMap.entries())
      .sort(([, a], [, b]) => a.level - b.level)
      .map(([name, data]) => ({
        name,
        level: `Level ${data.level}`,
        percentage: data.modules.length > 0
          ? Math.round(data.modules.reduce((sum, m) => sum + m.progress, 0) / data.modules.length)
          : 0,
        modules: data.modules,
      }));

    const activities = [
      ...recentActivities.map(s => ({
        type: 'tugas' as const,
        title: s.assignment.title,
        timestamp: s.submittedAt.toISOString(),
      })),
      ...achievements.map(a => ({
        type: 'badge' as const,
        title: a.badgeCode,
        timestamp: a.earnedAt.toISOString(),
      })),
    ].sort((a, b) => new Date(b.timestamp).getTime() - new Date(a.timestamp).getTime())
     .slice(0, 10);

    // Count actual resources from DB
    const [awsResources, activeSessions] = await Promise.all([
      prisma.awsResource.count({ where: { userId, status: { not: 'TERMINATED' } } }),
      prisma.linuxSession.count({ where: { userId, status: 'ACTIVE' } }),
    ]);

    res.json({
      success: true,
      data: {
        pendingTasks,
        completedTasks,
        avgScore,
        streak,
        progressAreas,
        activities,
        notifications: notifications.map(n => ({
          id: n.id,
          title: n.title,
          message: n.message,
          createdAt: n.createdAt,
          read: n.isRead,
        })),
        resources: {
          storageUsed: 0,
          storageTotal: 5,
          instancesActive: awsResources,
          instancesMax: 3,
          containersActive: activeSessions,
          containersMax: 2,
        },
      },
    });
  } catch (error) {
    next(error);
  }
});
```

---

### Task 8: Frontend - Fix Dashboard page

**Files:**
- Modify: `frontend/src/app/student/dashboard/page.tsx`

- [ ] **Step 1: Minor fixes to dashboard**

In the existing dashboard page, the main fix needed is in how it renders notifications from the API (the dashboard API now returns notifications directly in the dashboard response):

Replace the notification fetch integration in the dashboard:

In `fetchDashboard` function, add handling for `json.data.notifications`:

```typescript
setNotifications(json.data.notifications ?? []);
```

And remove the separate `fetchNotifications` call since notifications are now part of dashboard data.

Also, the dashboard already works well structurally. The main data fixes are backend-side (Task 7).
