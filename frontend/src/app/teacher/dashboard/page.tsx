"use client";

import { useEffect, useState, useCallback } from "react";
import { useRouter } from "next/navigation";
import { useAuthStore } from "@/stores/authStore";
import { cn } from "@/lib/utils";
import {
  School, Users, FileCheck, BarChart3, AlertCircle,
  RefreshCw, BookOpen, GraduationCap, TrendingUp,
} from "lucide-react";

const API_URL = process.env.NEXT_PUBLIC_API_URL || "http://localhost:3000";

interface ClassData {
  id: string;
  name: string;
  studentCount: number;
  assignmentCount: number;
}

interface DashboardData {
  totalClasses: number;
  totalStudents: number;
  totalAssignments: number;
  totalSubmissions: number;
  ungraded: number;
  avgScore: number;
  classes: ClassData[];
}

export default function TeacherDashboardPage() {
  const router = useRouter();
  const { user, token, isAuthenticated } = useAuthStore();
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [data, setData] = useState<DashboardData | null>(null);

  const fetchDashboard = useCallback(async () => {
    if (!token) return;
    setLoading(true);
    setError(null);
    try {
      const res = await fetch(`${API_URL}/api/teacher/dashboard`, {
        headers: { Authorization: `Bearer ${token}` },
      });
      if (!res.ok) throw new Error("Gagal memuat data");
      const json = await res.json();
      setData(json.data);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Terjadi kesalahan");
    } finally {
      setLoading(false);
    }
  }, [token]);

  useEffect(() => {
    if (!isAuthenticated || !token) { router.push("/login"); return; }
    fetchDashboard();
  }, [isAuthenticated, token, router, fetchDashboard]);

  if (!isAuthenticated || !token) return null;

  if (loading) {
    return (
      <div className="space-y-6 animate-pulse">
        <div className="h-8 w-64 bg-gray-200 rounded-lg" />
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          {[1, 2, 3, 4].map((i) => <div key={i} className="h-28 bg-gray-200 rounded-xl" />)}
        </div>
      </div>
    );
  }

  if (error) {
    return (
      <div className="flex flex-col items-center justify-center min-h-[60vh] gap-4">
        <AlertCircle className="w-12 h-12 text-red-400" />
        <p className="text-gray-600">{error}</p>
        <button onClick={fetchDashboard} className="flex items-center gap-2 px-6 py-3 bg-aws-orange text-white rounded-xl font-medium">
          <RefreshCw className="w-4 h-4" /> Coba Lagi
        </button>
      </div>
    );
  }

  const stats = [
    { label: "Kelas", value: data?.totalClasses ?? 0, icon: <School className="w-5 h-5" />, bg: "bg-blue-50 border-blue-200", text: "text-blue-600" },
    { label: "Siswa", value: data?.totalStudents ?? 0, icon: <Users className="w-5 h-5" />, bg: "bg-green-50 border-green-200", text: "text-green-600" },
    { label: "Tugas", value: data?.totalAssignments ?? 0, icon: <FileCheck className="w-5 h-5" />, bg: "bg-orange-50 border-orange-200", text: "text-orange-600" },
    { label: "Nilai Rata-rata", value: `${data?.avgScore ?? 0}%`, icon: <TrendingUp className="w-5 h-5" />, bg: "bg-purple-50 border-purple-200", text: "text-purple-600" },
  ];

  return (
    <div className="max-w-6xl mx-auto space-y-8">
      <div>
        <h1 className="text-2xl font-bold text-gray-900">Dashboard Guru</h1>
        <p className="text-gray-500 mt-1">Selamat datang, {user?.name}</p>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        {stats.map((s) => (
          <div key={s.label} className={cn("rounded-xl border p-5", s.bg)}>
            <div className="flex items-center justify-between mb-3">
              <span className="text-sm font-medium text-gray-600">{s.label}</span>
              <div className={cn("p-2 rounded-lg", s.text.replace("text-", "bg-").replace("600", "100"))}>{s.icon}</div>
            </div>
            <p className={cn("text-2xl font-bold", s.text)}>{s.value}</p>
          </div>
        ))}
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="bg-white rounded-xl border border-gray-200 p-6">
          <h2 className="text-lg font-semibold text-gray-900 mb-4 flex items-center gap-2">
            <GraduationCap className="w-5 h-5 text-aws-orange" />
            Kelas Saya
          </h2>
          {(data?.classes ?? []).length === 0 ? (
            <div className="text-center py-8 text-gray-400">
              <School className="w-10 h-10 mx-auto mb-2 opacity-50" />
              <p className="text-sm">Belum ada kelas</p>
            </div>
          ) : (
            <div className="space-y-3">
              {(data?.classes ?? []).map((cls) => (
                <div key={cls.id} className="flex items-center justify-between p-3 bg-gray-50 rounded-lg">
                  <div>
                    <p className="text-sm font-medium text-gray-900">{cls.name}</p>
                    <p className="text-xs text-gray-500 mt-0.5">
                      {cls.studentCount} siswa · {cls.assignmentCount} tugas
                    </p>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        <div className="bg-white rounded-xl border border-gray-200 p-6">
          <h2 className="text-lg font-semibold text-gray-900 mb-4 flex items-center gap-2">
            <FileCheck className="w-5 h-5 text-aws-orange" />
            Aktivitas Penilaian
          </h2>
          <div className="space-y-4">
            <div className="flex items-center justify-between p-4 bg-orange-50 rounded-xl border border-orange-200">
              <div className="flex items-center gap-3">
                <div className="p-2 bg-orange-100 rounded-lg">
                  <AlertCircle className="w-5 h-5 text-orange-600" />
                </div>
                <div>
                  <p className="text-sm font-medium text-gray-900">Tugas Perlu Dinilai</p>
                  <p className="text-xs text-gray-500">Pengumpulan yang belum diberi nilai</p>
                </div>
              </div>
              <span className="text-2xl font-bold text-orange-600">{data?.ungraded ?? 0}</span>
            </div>
            <div className="flex items-center justify-between p-4 bg-blue-50 rounded-xl border border-blue-200">
              <div className="flex items-center gap-3">
                <div className="p-2 bg-blue-100 rounded-lg">
                  <BarChart3 className="w-5 h-5 text-blue-600" />
                </div>
                <div>
                  <p className="text-sm font-medium text-gray-900">Total Pengumpulan</p>
                  <p className="text-xs text-gray-500">Semua pengumpulan tugas</p>
                </div>
              </div>
              <span className="text-2xl font-bold text-blue-600">{data?.totalSubmissions ?? 0}</span>
            </div>
            <button onClick={() => router.push("/teacher/assignments")}
              className="w-full py-3 bg-aws-orange text-white rounded-xl font-medium hover:bg-aws-orange/90 transition-colors">
              Lihat Semua Tugas
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
