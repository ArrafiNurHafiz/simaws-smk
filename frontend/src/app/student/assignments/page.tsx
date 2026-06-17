"use client";

import { useEffect, useState, useCallback } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { useAuthStore } from "@/stores/authStore";
import { Toast, showToast, type ToastType } from "@/components/shared/Toast";
import { cn } from "@/lib/utils";
import {
  FileText, Clock, AlertTriangle, CheckCircle, ChevronRight,
  Loader2, AlertCircle, RefreshCw, ArrowUpDown, Zap,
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

const TABS: { key: FilterTab; label: string }[] = [
  { key: "semua", label: "Semua" },
  { key: "belum", label: "Belum" },
  { key: "selesai", label: "Selesai" },
  { key: "terlambat", label: "Terlambat" },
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
  const [submitting, setSubmitting] = useState<string | null>(null);

  useEffect(() => {
    if (!isAuthenticated || !token) {
      router.push("/login");
      return;
    }
    fetchAssignments();
  }, [isAuthenticated, token, router]);

  useEffect(() => {
    const aid = searchParams.get("assignment");
    if (aid) setDetailId(aid);
  }, [searchParams]);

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
    setSubmitting(assignmentId);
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
      setSubmitting(null);
    }
  };

  const getFilteredAndSorted = (): Assignment[] => {
    const now = Date.now();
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
        case "status": {
          const order = { pending: 0, late: 1, submitted: 2, completed: 3 };
          return order[a.status] - order[b.status];
        }
        default: return 0;
      }
    });
    return filtered;
  };

  if (!isAuthenticated || !token) return null;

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

      <div className="flex flex-wrap gap-2" role="tablist">
        {TABS.map((tab) => {
          const count = tab.key === "semua" ? assignments.length
            : tab.key === "belum" ? assignments.filter((a) => a.status === "pending").length
            : tab.key === "selesai" ? assignments.filter((a) => a.status === "completed").length
            : assignments.filter((a) => a.status === "late").length;
          return (
            <button key={tab.key} role="tab" aria-selected={activeTab === tab.key}
              onClick={() => setActiveTab(tab.key)}
              className={cn("px-4 py-2 rounded-xl text-sm font-medium transition-colors",
                activeTab === tab.key ? "bg-aws-orange text-white" : "bg-white text-gray-600 border border-gray-200 hover:bg-gray-50"
              )}>{tab.label} ({count})</button>
          );
        })}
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
                      {deadlineInfo && (
                        <span className={cn("flex items-center gap-1", deadlineInfo.urgent ? "text-red-500 font-medium" : "")}>
                          <Clock className="w-3.5 h-3.5" />{deadlineInfo.text}
                        </span>
                      )}
                      {assignment.timeLimit ? (
                        <span><Clock className="w-3.5 h-3.5 inline" /> {assignment.timeLimit} menit</span>
                      ) : null}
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
                          disabled={submitting === assignment.id}
                          className="flex items-center gap-1 px-4 py-2 bg-aws-orange text-white rounded-xl text-sm font-medium hover:bg-aws-orange/90 disabled:bg-gray-300">
                          {submitting === assignment.id ? <Loader2 className="w-4 h-4 animate-spin" /> : <Send className="w-3.5 h-3.5" />}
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
                {detailAssignment.timeLimit ? (
                  <div className="p-3 bg-gray-50 rounded-lg">
                    <p className="text-gray-500">Batas Waktu</p>
                    <p className="font-medium">{detailAssignment.timeLimit} menit</p>
                  </div>
                ) : null}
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
              {(detailAssignment.status === "pending" || detailAssignment.status === "late") && (
                <button onClick={() => { setDetailId(null); handleSubmit(detailAssignment.id); }}
                  disabled={submitting === detailAssignment.id}
                  className="flex items-center gap-2 px-4 py-2 text-sm text-white bg-aws-orange rounded-lg hover:bg-aws-orange/90 disabled:bg-gray-300">
                  {submitting === detailAssignment.id ? <Loader2 className="w-4 h-4 animate-spin" /> : <Send className="w-4 h-4" />}
                  {detailAssignment.status === "late" ? "Kumpulkan (Terlambat)" : "Kumpulkan Tugas"}
                </button>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
