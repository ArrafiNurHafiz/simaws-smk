"use client";

import { useEffect, useState, useCallback } from "react";
import { useParams, useRouter } from "next/navigation";
import { useAuthStore } from "@/stores/authStore";
import { Toast, showToast, type ToastType } from "@/components/shared/Toast";
import { cn } from "@/lib/utils";
import {
  ArrowLeft, Clock, FileText, CheckCircle, AlertCircle,
  Loader2, RefreshCw, Send, Lock, Award, BookOpen,
  ChevronDown, Lightbulb,
} from "lucide-react";

const API_URL = process.env.NEXT_PUBLIC_API_URL || "http://localhost:3000";

type AssignmentType = "PRACTICE" | "AWS_SERVICE" | "ESSAY" | "MULTIPLE_CHOICE";
type SubmissionStatus = "pending" | "submitted" | "completed" | "late";

interface SubmissionData {
  id: string;
  status: string;
  score: number | null;
  attempts: number;
  hintUsed: number;
  submittedAt: string;
  gradedAt: string | null;
}

interface AssignmentData {
  id: string;
  title: string;
  description?: string | null;
  type: AssignmentType;
  points: number;
  deadline: string | null;
  timeLimit: number | null;
  createdAt: string;
  className: string;
  module: { id: string; title: string; level: number } | null;
  status: SubmissionStatus;
  submission: SubmissionData | null;
  validators: { id: string; type: string; hint1?: string | null; hint2?: string | null; hint3?: string | null }[];
}

const typeLabels: Record<AssignmentType, string> = {
  PRACTICE: "Praktik",
  AWS_SERVICE: "Layanan AWS",
  ESSAY: "Essay",
  MULTIPLE_CHOICE: "Pilihan Ganda",
};

const typeBadgeColors: Record<AssignmentType, string> = {
  PRACTICE: "bg-blue-50 text-blue-600 border-blue-200",
  AWS_SERVICE: "bg-orange-50 text-orange-600 border-orange-200",
  ESSAY: "bg-purple-50 text-purple-600 border-purple-200",
  MULTIPLE_CHOICE: "bg-green-50 text-green-600 border-green-200",
};

const statusConfig: Record<SubmissionStatus, { label: string; color: string; icon: React.ReactNode }> = {
  pending: { label: "Belum Dikerjakan", color: "text-gray-500 bg-gray-50", icon: <Clock className="w-4 h-4" /> },
  submitted: { label: "Terkumpul", color: "text-blue-600 bg-blue-50", icon: <Send className="w-4 h-4" /> },
  completed: { label: "Dinilai", color: "text-green-600 bg-green-50", icon: <CheckCircle className="w-4 h-4" /> },
  late: { label: "Terlambat", color: "text-red-600 bg-red-50", icon: <AlertCircle className="w-4 h-4" /> },
};

export default function AssignmentDetailPage() {
  const params = useParams();
  const router = useRouter();
  const { token, isAuthenticated } = useAuthStore();
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [assignment, setAssignment] = useState<AssignmentData | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [toast, setToast] = useState<{ message: string; type: ToastType } | null>(null);
  const [showHints, setShowHints] = useState(false);

  const fetchAssignment = useCallback(async () => {
    if (!token || !params.id) return;
    setLoading(true);
    setError(null);
    try {
      const res = await fetch(`${API_URL}/api/student/assignments/${params.id}`, {
        headers: { Authorization: `Bearer ${token}` },
      });
      if (!res.ok) {
        if (res.status === 404) throw new Error("Tugas tidak ditemukan");
        throw new Error("Gagal memuat tugas");
      }
      const json = await res.json();
      setAssignment(json.data);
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
    fetchAssignment();
  }, [isAuthenticated, token, router, fetchAssignment]);

  const handleSubmit = async () => {
    if (!token || !assignment || submitting) return;
    setSubmitting(true);
    try {
      const res = await fetch(`${API_URL}/api/student/assignments/${assignment.id}/submit`, {
        method: "POST",
        headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
        body: JSON.stringify({}),
      });
      if (!res.ok) throw new Error("Gagal mengumpulkan tugas");
      const json = await res.json();
      showToast(setToast, json.message || "Tugas berhasil dikumpulkan", "success");
      fetchAssignment();
    } catch (e) {
      showToast(setToast, e instanceof Error ? e.message : "Gagal mengumpulkan", "error");
    } finally {
      setSubmitting(false);
    }
  };

  const formatDate = (d: string | null) => {
    if (!d) return "-";
    return new Date(d).toLocaleDateString("id-ID", {
      weekday: "long", year: "numeric", month: "long", day: "numeric",
      hour: "2-digit", minute: "2-digit",
    });
  };

  if (!isAuthenticated || !token) return null;

  return (
    <div className="max-w-4xl mx-auto space-y-6">
      {toast && <Toast message={toast.message} type={toast.type} onClose={() => setToast(null)} />}

      <button onClick={() => router.push("/student/assignments")}
        className="flex items-center gap-2 text-gray-500 hover:text-gray-700 transition-colors">
        <ArrowLeft className="w-4 h-4" /> Kembali ke Tugas
      </button>

      {loading ? (
        <div className="space-y-4 animate-pulse">
          <div className="h-8 w-2/3 bg-gray-200 rounded-lg" />
          <div className="h-4 w-1/3 bg-gray-200 rounded-lg" />
          <div className="h-48 bg-gray-200 rounded-xl" />
        </div>
      ) : error ? (
        <div className="flex flex-col items-center py-16 gap-4">
          <AlertCircle className="w-12 h-12 text-red-400" />
          <p className="text-gray-600">{error}</p>
          <button onClick={fetchAssignment} className="flex items-center gap-2 px-6 py-3 bg-aws-orange text-white rounded-xl font-medium">
            <RefreshCw className="w-4 h-4" /> Coba Lagi
          </button>
        </div>
      ) : !assignment ? (
        <div className="text-center py-16 text-gray-400">
          <FileText className="w-16 h-16 mx-auto mb-4 opacity-50" />
          <p>Tugas tidak ditemukan</p>
        </div>
      ) : (
        <>
          <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-4">
            <div>
              <div className="flex items-center gap-2 mb-2">
                <span className={cn("px-2.5 py-0.5 text-xs font-medium rounded-full border", typeBadgeColors[assignment.type])}>
                  {typeLabels[assignment.type]}
                </span>
                <span className={cn("px-2.5 py-0.5 text-xs font-medium rounded-full flex items-center gap-1", statusConfig[assignment.status].color)}>
                  {statusConfig[assignment.status].icon}
                  {statusConfig[assignment.status].label}
                </span>
              </div>
              <h1 className="text-2xl font-bold text-gray-900">{assignment.title}</h1>
              <div className="flex flex-wrap items-center gap-4 mt-2 text-sm text-gray-500">
                <span className="flex items-center gap-1"><BookOpen className="w-4 h-4" /> {assignment.className}</span>
                {assignment.module && (
                  <span className="flex items-center gap-1"><Award className="w-4 h-4" /> Level {assignment.module.level}: {assignment.module.title}</span>
                )}
                <span className="flex items-center gap-1"><FileText className="w-4 h-4" /> {assignment.points} poin</span>
              </div>
            </div>
            {assignment.status !== "completed" && assignment.status !== "submitted" && (
              <button onClick={handleSubmit} disabled={submitting}
                className={cn(
                  "flex items-center gap-2 px-6 py-3 rounded-xl font-medium transition-all",
                  submitting
                    ? "bg-gray-200 text-gray-400 cursor-not-allowed"
                    : "bg-aws-orange text-white hover:bg-aws-orange/90 shadow-md shadow-orange-200"
                )}>
                {submitting ? <Loader2 className="w-4 h-4 animate-spin" /> : <Send className="w-4 h-4" />}
                {submitting ? "Mengumpulkan..." : "Kumpulkan Tugas"}
              </button>
            )}
          </div>

          {assignment.deadline && (
            <div className={cn(
              "flex items-center gap-2 px-4 py-3 rounded-xl border text-sm",
              assignment.status === "late" || (assignment.status === "pending" && new Date(assignment.deadline) < new Date())
                ? "bg-red-50 border-red-200 text-red-700"
                : "bg-gray-50 border-gray-200 text-gray-600"
            )}>
              <Clock className="w-4 h-4" />
              <span>Deadline: {formatDate(assignment.deadline)}</span>
            </div>
          )}

          {assignment.description && (
            <div className="bg-white rounded-xl border border-gray-200 p-6">
              <h2 className="text-sm font-semibold text-gray-900 mb-3">Deskripsi Tugas</h2>
              <p className="text-gray-600 whitespace-pre-wrap leading-relaxed">{assignment.description}</p>
            </div>
          )}

          {assignment.validators.length > 0 && (
            <div className="bg-white rounded-xl border border-gray-200 p-6">
              <button onClick={() => setShowHints(!showHints)}
                className="flex items-center gap-2 text-sm font-semibold text-gray-900">
                <Lightbulb className="w-4 h-4 text-aws-orange" />
                Petunjuk Validasi
                <ChevronDown className={cn("w-4 h-4 transition-transform", showHints && "rotate-180")} />
              </button>
              {showHints && (
                <ul className="mt-3 space-y-2">
                  {assignment.validators.map((v, i) => (
                    <li key={v.id} className="text-sm text-gray-600 pl-6 border-l-2 border-orange-200">
                      <span className="font-medium text-gray-700">Validator {i + 1}:</span>
                      {[v.hint1, v.hint2, v.hint3].filter(Boolean).map((h, j) => (
                        <p key={j} className="text-gray-500 mt-0.5">Hint {j + 1}: {h}</p>
                      ))}
                    </li>
                  ))}
                </ul>
              )}
            </div>
          )}

          {assignment.submission && (
            <div className="bg-white rounded-xl border border-gray-200 p-6">
              <h2 className="text-sm font-semibold text-gray-900 mb-4">Riwayat Pengumpulan</h2>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
                <div className="p-3 bg-gray-50 rounded-lg">
                  <p className="text-xs text-gray-500">Status</p>
                  <p className="text-sm font-medium text-gray-900 mt-1">{assignment.submission.status}</p>
                </div>
                <div className="p-3 bg-gray-50 rounded-lg">
                  <p className="text-xs text-gray-500">Skor</p>
                  <p className="text-sm font-medium text-gray-900 mt-1">
                    {assignment.submission.score !== null ? `${assignment.submission.score}/${assignment.points}` : "-"}
                  </p>
                </div>
                <div className="p-3 bg-gray-50 rounded-lg">
                  <p className="text-xs text-gray-500">Percobaan</p>
                  <p className="text-sm font-medium text-gray-900 mt-1">{assignment.submission.attempts}x</p>
                </div>
                <div className="p-3 bg-gray-50 rounded-lg">
                  <p className="text-xs text-gray-500">Hint Digunakan</p>
                  <p className="text-sm font-medium text-gray-900 mt-1">{assignment.submission.hintUsed}x</p>
                </div>
              </div>
              {assignment.submission.score !== null && (
                <div className="mt-4">
                  <div className="flex items-center justify-between mb-2">
                    <span className="text-sm text-gray-600">Nilai</span>
                    <span className="text-2xl font-bold text-aws-orange">{assignment.submission.score}/{assignment.points}</span>
                  </div>
                  <div className="w-full h-2.5 bg-gray-100 rounded-full overflow-hidden">
                    <div className="h-full bg-gradient-to-r from-aws-orange to-orange-400 rounded-full transition-all"
                      style={{ width: `${(assignment.submission.score / assignment.points) * 100}%` }} />
                  </div>
                </div>
              )}
            </div>
          )}
        </>
      )}
    </div>
  );
}
