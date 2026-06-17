"use client";

import { useEffect, useState, useCallback } from "react";
import { useRouter, useParams } from "next/navigation";
import Link from "next/link";
import { useAuthStore } from "@/stores/authStore";
import { Toast, type ToastType } from "@/components/shared/Toast";
import { cn } from "@/lib/utils";
import {
  ArrowLeft, School, Users, BookOpen, FileText, ChevronRight,
  AlertCircle, RefreshCw, CheckCircle, Clock, AlertTriangle,
  Zap, User, Hash, Layers, Copy, Check,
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

const TABS = [
  { key: "assignments" as const, label: "Tugas", icon: "assignments" },
  { key: "modules" as const, label: "Modul", icon: "modules" },
  { key: "members" as const, label: "Anggota", icon: "members" },
];

function getDeadlineInfo(deadline: string | null | undefined): { text: string; urgent: boolean } | null {
  if (!deadline) return null;
  const diff = new Date(deadline).getTime() - Date.now();
  if (diff < 0) return { text: "Terlambat", urgent: true };
  const hours = Math.floor(diff / 3600000);
  if (hours < 1) return { text: "< 1 jam", urgent: true };
  if (hours < 24) return { text: `${hours} jam`, urgent: true };
  return { text: `${Math.floor(hours / 24)} hari`, urgent: false };
}

export default function StudentClassDetailPage() {
  const router = useRouter();
  const params = useParams();
  const { user, token, isAuthenticated } = useAuthStore();
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [toast, setToast] = useState<{ message: string; type: ToastType } | null>(null);
  const [classData, setClassData] = useState<ClassDetail | null>(null);
  const [activeTab, setActiveTab] = useState<Tab>("assignments");
  const [codeCopied, setCodeCopied] = useState(false);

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
              <code className="bg-gray-100 px-1.5 py-0.5 rounded text-xs font-mono">{classData.code}</code>
              <button
                onClick={() => { navigator.clipboard.writeText(classData.code); setCodeCopied(true); setTimeout(() => setCodeCopied(false), 1500); }}
                className="p-1 hover:bg-gray-100 rounded transition-colors"
                title="Salin kode kelas"
              >
                {codeCopied ? <Check className="w-3.5 h-3.5 text-green-500" /> : <Copy className="w-3.5 h-3.5 text-gray-400" />}
              </button>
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

          <div className="flex gap-2 border-b border-gray-200 pb-0" role="tablist">
            {TABS.map((tab) => {
              const count = tab.key === "assignments" ? classData.assignments.length : tab.key === "modules" ? classData.modules.length : classData.memberCount;
              return (
              <button
                key={tab.key}
                role="tab"
                aria-selected={activeTab === tab.key}
                aria-controls={`panel-${tab.key}`}
                onClick={() => setActiveTab(tab.key)}
                className={cn(
                  "flex items-center gap-2 px-4 py-3 text-sm font-medium border-b-2 transition-colors",
                  activeTab === tab.key
                    ? "border-aws-orange text-aws-orange"
                    : "border-transparent text-gray-500 hover:text-gray-700"
                )}
              >
                <Layers className="w-4 h-4" />
                {tab.label}
                <span className="text-xs bg-gray-100 px-1.5 py-0.5 rounded-full">{count}</span>
              </button>
              );
            })}
          </div>

          {activeTab === "assignments" && (
            <div id="panel-assignments" role="tabpanel" className="space-y-3">
              {classData.assignments.length === 0 ? (
                <div className="bg-white rounded-xl border border-gray-200 p-12 text-center">
                  <FileText className="w-12 h-12 text-gray-300 mx-auto mb-3" />
                  <p className="text-gray-500">Belum ada tugas di kelas ini</p>
                </div>
              ) : (
                classData.assignments.map((a) => {
                  const deadlineInfo = getDeadlineInfo(a.deadline);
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
                              onClick={() => router.push(`/student/assignments/${a.id}`)}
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
            <div id="panel-modules" role="tabpanel" className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {classData.modules.length === 0 ? (
                <div className="col-span-full bg-white rounded-xl border border-gray-200 p-12 text-center">
                  <BookOpen className="w-12 h-12 text-gray-300 mx-auto mb-3" />
                  <p className="text-gray-500">Belum ada modul di kelas ini</p>
                </div>
              ) : (
                classData.modules.map((m) => (
                  <Link key={m.id} href={`/student/linux/level/${m.id}`} className="bg-white rounded-xl border border-gray-200 p-5 hover:shadow-md transition-shadow group">
                    <div className="flex items-start justify-between mb-3">
                      <div className="flex items-center gap-3">
                        <div className={cn("p-2 rounded-lg", m.status === "COMPLETED" ? "bg-green-50" : "bg-orange-50")}>
                          {m.status === "COMPLETED"
                            ? <CheckCircle className="w-5 h-5 text-green-500" />
                            : <BookOpen className="w-5 h-5 text-aws-orange" />
                          }
                        </div>
                        <div>
                          <h3 className="font-semibold text-gray-900 text-sm group-hover:text-aws-orange transition-colors">{m.title}</h3>
                          <p className="text-xs text-gray-500">Level {m.level} • {m.assignmentCount} tugas</p>
                        </div>
                      </div>
                      {m.status === "COMPLETED" ? (
                        <span className="px-2 py-0.5 bg-green-50 text-green-600 text-xs font-medium rounded-full">Selesai</span>
                      ) : (
                        <ChevronRight className="w-4 h-4 text-gray-300 group-hover:text-aws-orange transition-colors" />
                      )}
                    </div>
                    <div className="flex items-center gap-2">
                      <div className="flex-1 h-1.5 bg-gray-100 rounded-full overflow-hidden">
                        <div className="h-full bg-gradient-to-r from-aws-orange to-orange-400 rounded-full transition-all" style={{ width: `${m.progress}%` }} />
                      </div>
                      <span className="text-xs text-gray-400">{m.progress}%</span>
                    </div>
                  </Link>
                ))
              )}
            </div>
          )}

          {activeTab === "members" && (
            <div id="panel-members" role="tabpanel" className="bg-white rounded-xl border border-gray-200 divide-y divide-gray-100">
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
