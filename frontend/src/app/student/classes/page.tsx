"use client";

import { useEffect, useState, useCallback } from "react";
import { useRouter } from "next/navigation";
import { useAuthStore } from "@/stores/authStore";
import { Toast, showToast, type ToastType } from "@/components/shared/Toast";
import { cn } from "@/lib/utils";
import {
  School,
  Users,
  BookOpen,
  ChevronRight,
  Plus,
  Loader2,
  AlertCircle,
  RefreshCw,
  User,
  Hash,
  LogIn,
} from "lucide-react";

const API_URL = process.env.NEXT_PUBLIC_API_URL || "http://localhost:3000";

interface ClassData {
  id: string;
  name: string;
  teacherName: string;
  code: string;
  memberCount: number;
  assignmentsCompleted: number;
  assignmentsTotal: number;
}

const normalizeClass = (c: any): ClassData => ({
  id: c.id,
  name: c.name,
  teacherName: typeof c.teacher === "string" ? c.teacher : c.teacher?.name ?? c.teacherName ?? "-",
  code: c.code ?? "",
  memberCount: c.memberCount ?? c._count?.members ?? 0,
  assignmentsCompleted: c.assignmentsCompleted ?? c._count?.assignments ?? 0,
  assignmentsTotal: c.assignmentsTotal ?? 0,
});

export default function StudentClassesPage() {
  const router = useRouter();
  const { user, token, isAuthenticated } = useAuthStore();
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [toast, setToast] = useState<{ message: string; type: ToastType } | null>(null);
  const [classes, setClasses] = useState<ClassData[]>([]);
  const [joinCode, setJoinCode] = useState("");
  const [joining, setJoining] = useState(false);

  const fetchClasses = useCallback(async () => {
    if (!token) return;
    setLoading(true);
    setError(null);
    try {
      const res = await fetch(`${API_URL}/api/classes/my`, {
        headers: { Authorization: `Bearer ${token}` },
      });
      if (!res.ok) throw new Error("Gagal memuat kelas");
      const json = await res.json();
      const raw = json.data?.classes ?? json.data ?? json.classes ?? [];
      setClasses((Array.isArray(raw) ? raw : []).map(normalizeClass));
    } catch (e) {
      setError(e instanceof Error ? e.message : "Terjadi kesalahan");
    } finally {
      setLoading(false);
    }
  }, [token]);

  useEffect(() => {
    if (!isAuthenticated || !token) {
      router.push("/login");
      return;
    }
    fetchClasses();
  }, [isAuthenticated, token, router, fetchClasses]);

  const handleJoinClass = async () => {
    if (!token || !joinCode.trim()) return;
    setJoining(true);
    try {
      const res = await fetch(`${API_URL}/api/classes/join`, {
        method: "POST",
        headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
        body: JSON.stringify({ code: joinCode.trim() }),
      });
      const json = await res.json();
      if (res.ok && json.success) {
        showToast(setToast, "Berhasil bergabung ke kelas!", "success");
        setJoinCode("");
        fetchClasses();
      } else {
        showToast(setToast, json.message || "Kode kelas tidak valid", "error");
      }
    } catch {
      showToast(setToast, "Terjadi kesalahan jaringan", "error");
    } finally {
      setJoining(false);
    }
  };

  if (!isAuthenticated || !token) return null;

  return (
    <div className="max-w-5xl mx-auto space-y-8">
      {toast && <Toast message={toast.message} type={toast.type} onClose={() => setToast(null)} />}

      <div>
        <h1 className="text-2xl font-bold text-gray-900">Kelas Saya</h1>
        <p className="text-gray-500 mt-1">Kelola kelas dan tugas sekolah kamu</p>
      </div>

      <div className="bg-white rounded-2xl border border-gray-200 p-6">
        <h2 className="text-lg font-semibold text-gray-900 mb-4 flex items-center gap-2">
          <LogIn className="w-5 h-5 text-aws-orange" />
          Gabung Kelas
        </h2>
        <div className="flex items-center gap-3">
          <div className="relative flex-1 max-w-md">
            <Hash className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-gray-400" />
            <input
              type="text"
              value={joinCode}
              onChange={(e) => setJoinCode(e.target.value)}
              placeholder="Masukkan kode kelas"
              className="w-full pl-9 pr-4 py-2.5 bg-gray-50 border border-gray-200 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-aws-orange focus:border-transparent"
              aria-label="Kode kelas"
              onKeyDown={(e) => e.key === "Enter" && handleJoinClass()}
            />
          </div>
          <button
            onClick={handleJoinClass}
            disabled={joining || !joinCode.trim()}
            className="flex items-center gap-2 px-6 py-2.5 bg-aws-orange text-white rounded-xl text-sm font-medium hover:bg-aws-orange/90 disabled:bg-gray-300 disabled:text-gray-500 transition-colors"
          >
            {joining ? <Loader2 className="w-4 h-4 animate-spin" /> : <Plus className="w-4 h-4" />}
            Gabung
          </button>
        </div>
      </div>

      {loading ? (
        <div className="space-y-4 animate-pulse">
          {[1, 2].map((i) => (
            <div key={i} className="h-32 bg-gray-200 rounded-2xl" />
          ))}
        </div>
      ) : error ? (
        <div className="flex flex-col items-center justify-center py-16 gap-4">
          <AlertCircle className="w-12 h-12 text-red-400" />
          <p className="text-gray-600">{error}</p>
          <button onClick={fetchClasses} className="flex items-center gap-2 px-6 py-3 bg-aws-orange text-white rounded-xl font-medium hover:bg-aws-orange/90 transition-colors">
            <RefreshCw className="w-4 h-4" />
            Coba Lagi
          </button>
        </div>
      ) : classes.length === 0 ? (
        <div className="bg-white rounded-2xl border border-gray-200 p-12 text-center">
          <School className="w-16 h-16 text-gray-300 mx-auto mb-4" />
          <h3 className="text-lg font-semibold text-gray-700 mb-2">Belum Ada Kelas</h3>
          <p className="text-gray-500 max-w-md mx-auto mb-6">
            Kamu belum bergabung ke kelas manapun. Masukkan kode kelas dari gurumu untuk memulai.
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {classes.map((cls) => (
            <div key={cls.id} className="bg-white rounded-2xl border border-gray-200 p-6 hover:shadow-md transition-shadow">
              <div className="flex items-start justify-between mb-3">
                <div>
                  <h3 className="text-lg font-semibold text-gray-900">{cls.name}</h3>
                    <div className="flex items-center gap-1 text-sm text-gray-500 mt-1">
                      <User className="w-3.5 h-3.5" />
                      {cls.teacherName}
                    </div>
                </div>
                <div className="p-2 bg-orange-50 rounded-lg">
                  <School className="w-5 h-5 text-aws-orange" />
                </div>
              </div>
              <div className="flex items-center gap-4 text-sm text-gray-500 mb-4">
                <span className="flex items-center gap-1">
                  <Hash className="w-3.5 h-3.5" />
                  {cls.code}
                </span>
                <span className="flex items-center gap-1">
                  <Users className="w-3.5 h-3.5" />
                  {cls.memberCount} anggota
                </span>
              </div>
              <div className="mb-4">
                <div className="flex items-center justify-between text-sm mb-1">
                  <span className="text-gray-500">Progress Tugas</span>
                  <span className="text-gray-700 font-medium">{cls.assignmentsCompleted}/{cls.assignmentsTotal}</span>
                </div>
                <div className="w-full h-2 bg-gray-100 rounded-full overflow-hidden">
                  <div
                    className="h-full bg-gradient-to-r from-aws-orange to-orange-400 rounded-full transition-all"
                    style={{ width: `${cls.assignmentsTotal > 0 ? (cls.assignmentsCompleted / cls.assignmentsTotal) * 100 : 0}%` }}
                  />
                </div>
              </div>
              <button
                onClick={() => router.push(`/student/classes/${cls.id}`)}
                className="flex items-center justify-center gap-2 w-full py-2.5 bg-gray-50 hover:bg-orange-50 text-gray-700 hover:text-aws-orange rounded-xl text-sm font-medium border border-gray-200 hover:border-orange-300 transition-colors"
              >
                Buka Kelas
                <ChevronRight className="w-4 h-4" />
              </button>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
