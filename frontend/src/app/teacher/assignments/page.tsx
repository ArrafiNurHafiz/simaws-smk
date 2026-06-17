"use client";

import { useEffect, useState, useCallback } from "react";
import { useRouter } from "next/navigation";
import { useAuthStore } from "@/stores/authStore";
import { Toast, showToast, type ToastType } from "@/components/shared/Toast";
import { cn } from "@/lib/utils";
import {
  FileCheck, Clock, AlertCircle, RefreshCw,
  School, BookOpen, Eye, CheckCircle,
  Plus, FileText, Trash2, ToggleRight,
} from "lucide-react";

const API_URL = process.env.NEXT_PUBLIC_API_URL || "http://localhost:3000";

type AssignmentType = "PRACTICE" | "AWS_SERVICE" | "ESSAY" | "MULTIPLE_CHOICE";

interface AssignmentItem {
  id: string;
  title: string;
  type: AssignmentType;
  points: number;
  deadline: string | null;
  isPublished: boolean;
  className: string;
  moduleName: string | null;
  submissionCount: number;
  ungradedCount: number;
}

const typeLabels: Record<AssignmentType, string> = {
  PRACTICE: "Praktik",
  AWS_SERVICE: "AWS",
  ESSAY: "Essay",
  MULTIPLE_CHOICE: "PG",
};

export default function TeacherAssignmentsPage() {
  const router = useRouter();
  const { token, isAuthenticated } = useAuthStore();
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [assignments, setAssignments] = useState<AssignmentItem[]>([]);
  const [toast, setToast] = useState<{ message: string; type: ToastType } | null>(null);

  const fetchAssignments = useCallback(async () => {
    if (!token) return;
    setLoading(true);
    setError(null);
    try {
      const res = await fetch(`${API_URL}/api/teacher/assignments`, {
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

  useEffect(() => {
    if (!isAuthenticated || !token) { router.push("/login"); return; }
    fetchAssignments();
  }, [isAuthenticated, token, router, fetchAssignments]);

  if (!isAuthenticated || !token) return null;

  return (
    <div className="max-w-5xl mx-auto space-y-6">
      {toast && <Toast message={toast.message} type={toast.type} onClose={() => setToast(null)} />}

      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold text-gray-900">Tugas</h1>
          <p className="text-gray-500 mt-1">Kelola tugas dan nilai pengumpulan siswa</p>
        </div>
        <button
          onClick={() => router.push("/teacher/assignments/create")}
          className="flex items-center gap-2 px-4 py-2 bg-aws-orange text-white rounded-lg hover:bg-aws-orange/90 transition-colors text-sm font-medium"
        >
          <Plus className="w-4 h-4" /> Buat Tugas Baru
        </button>
      </div>

      {loading ? (
        <div className="space-y-3 animate-pulse">
          {[1, 2, 3, 4].map((i) => <div key={i} className="h-20 bg-gray-200 rounded-xl" />)}
        </div>
      ) : error ? (
        <div className="flex flex-col items-center py-16 gap-4">
          <AlertCircle className="w-12 h-12 text-red-400" />
          <p className="text-gray-600">{error}</p>
          <button onClick={fetchAssignments} className="flex items-center gap-2 px-6 py-3 bg-aws-orange text-white rounded-xl font-medium">
            <RefreshCw className="w-4 h-4" /> Coba Lagi
          </button>
        </div>
      ) : assignments.length === 0 ? (
        <div className="bg-white rounded-2xl border border-gray-200 p-12 text-center">
          <FileCheck className="w-16 h-16 text-gray-300 mx-auto mb-4" />
          <h3 className="text-lg font-semibold text-gray-700 mb-2">Belum Ada Tugas</h3>
          <p className="text-gray-500">Klik "Buat Tugas Baru" untuk membuat tugas.</p>
        </div>
      ) : (
        <div className="space-y-3">
          {assignments.map((a) => (
            <div key={a.id}
              className="bg-white rounded-xl border border-gray-200 p-5 hover:border-aws-orange/30 hover:shadow-md transition-all">
              <div className="flex items-start justify-between gap-4">
                <div className="flex-1 min-w-0">
                  <div className="flex items-center gap-2 mb-1">
                    <span className={cn(
                      "px-2 py-0.5 text-xs font-medium rounded-full border",
                      a.type === "PRACTICE" && "bg-blue-50 text-blue-600 border-blue-200",
                      a.type === "AWS_SERVICE" && "bg-orange-50 text-orange-600 border-orange-200",
                      a.type === "ESSAY" && "bg-purple-50 text-purple-600 border-purple-200",
                      a.type === "MULTIPLE_CHOICE" && "bg-green-50 text-green-600 border-green-200",
                    )}>{typeLabels[a.type]}</span>
                    {!a.isPublished && (
                      <span className="px-2 py-0.5 text-xs font-medium rounded-full bg-gray-100 text-gray-500 border border-gray-200">
                        Draft
                      </span>
                    )}
                  </div>
                  <h3 className="text-sm font-semibold text-gray-900">{a.title}</h3>
                  <div className="flex flex-wrap items-center gap-3 mt-1 text-xs text-gray-500">
                    <span className="flex items-center gap-1"><School className="w-3 h-3" /> {a.className}</span>
                    {a.moduleName && <span className="flex items-center gap-1"><BookOpen className="w-3 h-3" /> {a.moduleName}</span>}
                    <span className="flex items-center gap-1"><FileCheck className="w-3 h-3" /> {a.points} poin</span>
                    {a.deadline && <span className="flex items-center gap-1"><Clock className="w-3 h-3" /> {new Date(a.deadline).toLocaleDateString("id-ID")}</span>}
                  </div>
                </div>
                <div className="flex items-center gap-4">
                  {a.ungradedCount > 0 && (
                    <div className="text-center">
                      <p className="text-lg font-bold text-orange-600">{a.ungradedCount}</p>
                      <p className="text-xs text-gray-500">perlu dinilai</p>
                    </div>
                  )}
                  {a.ungradedCount === 0 && a.submissionCount > 0 && (
                    <div className="text-center">
                      <CheckCircle className="w-6 h-6 text-green-500 mx-auto" />
                      <p className="text-xs text-green-600 mt-0.5">selesai</p>
                    </div>
                  )}
                  <div className="flex items-center gap-1">
                    {!a.isPublished && (
                      <button
                        onClick={async () => {
                          try {
                            const res = await fetch(`${API_URL}/api/assignments/${a.id}`, {
                              method: "PATCH",
                              headers: { Authorization: `Bearer ${token}` },
                            });
                            if (!res.ok) throw new Error();
                            fetchAssignments();
                            setToast({ message: "Tugas dipublikasikan", type: "success" });
                          } catch {
                            setToast({ message: "Gagal mempublikasikan", type: "error" });
                          }
                        }}
                        className="p-1.5 text-gray-400 hover:text-green-500 rounded-lg transition-colors"
                        title="Publikasikan"
                      >
                        <ToggleRight className="w-4 h-4" />
                      </button>
                    )}
                    <button
                      onClick={() => router.push(`/teacher/assignments/${a.id}/edit`)}
                      className="p-1.5 text-gray-400 hover:text-aws-orange rounded-lg transition-colors"
                      title="Edit"
                    >
                      <FileText className="w-4 h-4" />
                    </button>
                    <button
                      onClick={async () => {
                        if (!confirm("Hapus tugas ini?")) return;
                        try {
                          const res = await fetch(`${API_URL}/api/assignments/${a.id}`, {
                            method: "DELETE",
                            headers: { Authorization: `Bearer ${token}` },
                          });
                          if (!res.ok) throw new Error();
                          fetchAssignments();
                          setToast({ message: "Tugas berhasil dihapus", type: "success" });
                        } catch {
                          setToast({ message: "Gagal menghapus tugas", type: "error" });
                        }
                      }}
                      className="p-1.5 text-gray-400 hover:text-red-500 rounded-lg transition-colors"
                      title="Hapus"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                    <button
                      onClick={() => router.push(`/teacher/assignments/${a.id}`)}
                      className="flex items-center gap-1.5 px-4 py-2 bg-aws-orange text-white text-sm rounded-lg font-medium hover:bg-aws-orange/90 transition-colors"
                    >
                      <Eye className="w-4 h-4" /> Lihat
                    </button>
                  </div>
                </div>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
