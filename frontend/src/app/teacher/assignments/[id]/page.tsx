"use client";

import { useEffect, useState, useCallback } from "react";
import { useParams, useRouter } from "next/navigation";
import { useAuthStore } from "@/stores/authStore";
import { Toast, showToast, type ToastType } from "@/components/shared/Toast";
import { cn } from "@/lib/utils";
import {
  ArrowLeft, Clock, CheckCircle, AlertCircle, RefreshCw,
  School, User, Award, Send, FileText,
} from "lucide-react";

const API_URL = process.env.NEXT_PUBLIC_API_URL || "http://localhost:3000";

interface Student {
  id: string;
  name: string;
  email: string;
  avatar: string | null;
}

interface SubmissionItem {
  id: string;
  status: string;
  score: number | null;
  attempts: number;
  hintUsed: number;
  submittedAt: string;
  gradedAt: string | null;
  student: Student;
}

interface AssignmentInfo {
  id: string;
  title: string;
  type: string;
  points: number;
  deadline: string | null;
  className: string;
}

export default function TeacherGradingPage() {
  const params = useParams();
  const router = useRouter();
  const { token, isAuthenticated } = useAuthStore();
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [assignment, setAssignment] = useState<AssignmentInfo | null>(null);
  const [submissions, setSubmissions] = useState<SubmissionItem[]>([]);
  const [toast, setToast] = useState<{ message: string; type: ToastType } | null>(null);
  const [gradingId, setGradingId] = useState<string | null>(null);
  const [scoreInput, setScoreInput] = useState<Record<string, string>>({});

  const fetchData = useCallback(async () => {
    if (!token || !params.id) return;
    setLoading(true);
    setError(null);
    try {
      const res = await fetch(`${API_URL}/api/teacher/assignments/${params.id}/submissions`, {
        headers: { Authorization: `Bearer ${token}` },
      });
      if (!res.ok) {
        if (res.status === 404) throw new Error("Tugas tidak ditemukan");
        throw new Error("Gagal memuat data");
      }
      const json = await res.json();
      setAssignment(json.data.assignment);
      setSubmissions(json.data.submissions);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Terjadi kesalahan");
    } finally {
      setLoading(false);
    }
  }, [token, params.id]);

  useEffect(() => {
    if (!isAuthenticated || !token) { router.push("/login"); return; }
    fetchData();
  }, [isAuthenticated, token, router, fetchData]);

  const handleGrade = async (submissionId: string) => {
    if (!token || !assignment || gradingId === submissionId) return;
    const score = parseInt(scoreInput[submissionId]);
    if (isNaN(score) || score < 0) {
      showToast(setToast, "Masukkan skor yang valid", "error");
      return;
    }
    if (score > assignment.points) {
      showToast(setToast, `Skor maksimal ${assignment.points}`, "error");
      return;
    }
    setGradingId(submissionId);
    try {
      const res = await fetch(`${API_URL}/api/teacher/assignments/${params.id}/submissions/${submissionId}/grade`, {
        method: "PATCH",
        headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
        body: JSON.stringify({ score }),
      });
      if (!res.ok) throw new Error("Gagal menyimpan nilai");
      showToast(setToast, "Nilai berhasil disimpan", "success");
      fetchData();
    } catch (e) {
      showToast(setToast, e instanceof Error ? e.message : "Gagal menyimpan", "error");
    } finally {
      setGradingId(null);
    }
  };

  const statusIcon = (status: string) => {
    switch (status) {
      case "GRADED": return <CheckCircle className="w-4 h-4 text-green-500" />;
      case "SUBMITTED": return <Send className="w-4 h-4 text-blue-500" />;
      case "LATE": return <Clock className="w-4 h-4 text-red-500" />;
      default: return <AlertCircle className="w-4 h-4 text-gray-400" />;
    }
  };

  const statusLabel = (status: string) => {
    switch (status) {
      case "GRADED": return "Dinilai";
      case "SUBMITTED": return "Terkumpul";
      case "LATE": return "Terlambat";
      case "DRAFT": return "Draft";
      default: return status;
    }
  };

  if (!isAuthenticated || !token) return null;

  return (
    <div className="max-w-4xl mx-auto space-y-6">
      {toast && <Toast message={toast.message} type={toast.type} onClose={() => setToast(null)} />}

      <button onClick={() => router.push("/teacher/assignments")}
        className="flex items-center gap-2 text-gray-500 hover:text-gray-700">
        <ArrowLeft className="w-4 h-4" /> Kembali
      </button>

      {loading ? (
        <div className="space-y-3 animate-pulse">
          <div className="h-8 w-2/3 bg-gray-200 rounded-lg" />
          <div className="h-4 w-1/3 bg-gray-200 rounded-lg" />
          <div className="space-y-2">
            {[1, 2, 3].map(i => <div key={i} className="h-16 bg-gray-200 rounded-xl" />)}
          </div>
        </div>
      ) : error ? (
        <div className="flex flex-col items-center py-16 gap-4">
          <AlertCircle className="w-12 h-12 text-red-400" />
          <p className="text-gray-600">{error}</p>
          <button onClick={fetchData} className="px-6 py-3 bg-aws-orange text-white rounded-xl font-medium">
            <RefreshCw className="w-4 h-4 inline mr-2" />Coba Lagi
          </button>
        </div>
      ) : !assignment ? (
        <div className="text-center py-16 text-gray-400">
          <FileText className="w-16 h-16 mx-auto mb-4 opacity-50" />
          <p>Tugas tidak ditemukan</p>
        </div>
      ) : (
        <>
          <div>
            <h1 className="text-2xl font-bold text-gray-900">{assignment.title}</h1>
            <div className="flex items-center gap-4 mt-2 text-sm text-gray-500">
              <span className="flex items-center gap-1"><School className="w-3 h-3" /> {assignment.className}</span>
              <span className="flex items-center gap-1"><Award className="w-3 h-3" /> {assignment.points} poin</span>
              {assignment.deadline && (
                <span className="flex items-center gap-1"><Clock className="w-3 h-3" /> Deadline: {new Date(assignment.deadline).toLocaleDateString("id-ID")}</span>
              )}
            </div>
          </div>

          <div className="flex items-center gap-2 text-sm text-gray-500 bg-gray-50 rounded-xl px-4 py-3 border border-gray-200">
            <User className="w-4 h-4" />
            <span>{submissions.length} siswa mengumpulkan</span>
            <span className="text-gray-300 mx-1">·</span>
            <span className="text-orange-600 font-medium">{submissions.filter(s => s.status !== "GRADED").length} perlu dinilai</span>
          </div>

          {submissions.length === 0 ? (
            <div className="bg-white rounded-xl border border-gray-200 p-12 text-center">
              <Send className="w-12 h-12 text-gray-300 mx-auto mb-3" />
              <p className="text-gray-500">Belum ada pengumpulan</p>
            </div>
          ) : (
            <div className="space-y-2">
              {submissions.map((s) => (
                <div key={s.id} className="bg-white rounded-xl border border-gray-200 p-4">
                  <div className="flex items-center justify-between gap-4">
                    <div className="flex items-center gap-3 min-w-0">
                      <div className="w-9 h-9 rounded-full bg-orange-100 flex items-center justify-center flex-shrink-0">
                        <span className="text-sm font-semibold text-aws-orange">
                          {s.student.name.charAt(0).toUpperCase()}
                        </span>
                      </div>
                      <div className="min-w-0">
                        <p className="text-sm font-medium text-gray-900 truncate">{s.student.name}</p>
                        <div className="flex items-center gap-2 text-xs text-gray-400 mt-0.5">
                          <span className="flex items-center gap-1">{statusIcon(s.status)} {statusLabel(s.status)}</span>
                          {s.attempts > 0 && (
                            <>
                              <span>·</span>
                              <span>{s.attempts}x percobaan</span>
                            </>
                          )}
                          <span>·</span>
                          <span>{new Date(s.submittedAt).toLocaleDateString("id-ID")}</span>
                        </div>
                      </div>
                    </div>

                    {s.status === "GRADED" && s.score !== null ? (
                      <div className="flex items-center gap-3">
                        <div className="text-right">
                          <p className="text-lg font-bold text-green-600">{s.score}/{assignment.points}</p>
                          <p className="text-xs text-gray-400">Sudah Dinilai</p>
                        </div>
                      </div>
                    ) : (
                      <div className="flex items-center gap-2">
                        <input type="number" min={0} max={assignment.points}
                          value={scoreInput[s.id] ?? ""}
                          onChange={(e) => setScoreInput(prev => ({ ...prev, [s.id]: e.target.value }))}
                          placeholder={`0-${assignment.points}`}
                          className="w-20 px-3 py-2 text-sm border border-gray-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-aws-orange text-center" />
                        <button onClick={() => handleGrade(s.id)} disabled={gradingId === s.id}
                          className={cn(
                            "px-4 py-2 text-sm rounded-lg font-medium transition-colors",
                            gradingId === s.id
                              ? "bg-gray-200 text-gray-400 cursor-not-allowed"
                              : "bg-aws-orange text-white hover:bg-aws-orange/90"
                          )}>
                          {gradingId === s.id ? "..." : "Nilai"}
                        </button>
                      </div>
                    )}
                  </div>
                </div>
              ))}
            </div>
          )}
        </>
      )}
    </div>
  );
}
