"use client";

import { useState, useEffect, useCallback } from "react";
import { useAuthStore } from "@/stores/authStore";
import { Toast, ToastType } from "@/components/shared/Toast";
import {
  BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer,
} from "recharts";
import {
  Users, GraduationCap, BookOpen, ClipboardList,   Wifi, HardDrive,
  Server, Activity, ChevronRight, RefreshCw, BarChart3,
} from "lucide-react";
import { cn } from "@/lib/utils";

const API_URL = process.env.NEXT_PUBLIC_API_URL || "http://localhost:3000";

interface StatCard {
  title: string;
  value: number;
  change?: string;
  icon: React.ReactNode;
  color: string;
}

interface ActivityItem {
  id: string;
  user: string;
  action: string;
  target: string;
  time: string;
}

interface OnlineStudent {
  id: string;
  name: string;
  class: string;
  currentActivity: string;
}

interface ResourceUsage {
  label: string;
  used: number;
  total: number;
  color: string;
}

function StatCard({ title, value, change, icon, color }: StatCard) {
  return (
    <div className="bg-white rounded-xl border border-gray-200 p-5 shadow-sm hover:shadow-md transition-shadow">
      <div className="flex items-start justify-between">
        <div className="space-y-2">
          <p className="text-sm text-gray-500">{title}</p>
          <p className="text-3xl font-bold text-gray-900">{value.toLocaleString()}</p>
          {change && (
            <p className="text-xs text-aws-green font-medium flex items-center gap-1">
              <Activity className="w-3 h-3" />
              +{change} dari minggu lalu
            </p>
          )}
        </div>
        <div className={cn("p-3 rounded-lg", color)}>
          {icon}
        </div>
      </div>
    </div>
  );
}

export default function AdminDashboard() {
  const { token } = useAuthStore();
  const [mounted, setMounted] = useState(false);
  const [toast, setToast] = useState<{ message: string; type: ToastType } | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [stats, setStats] = useState({
    totalUsers: 0,
    activeClasses: 0,
    modulesPublished: 0,
    submissionsToday: 0,
    userGrowth: "0",
  });
  const [progressData, setProgressData] = useState<{ name: string; rate: number }[]>([]);
  const [activities, setActivities] = useState<ActivityItem[]>([]);
  const [onlineStudents, setOnlineStudents] = useState<OnlineStudent[]>([]);
  const [resources, setResources] = useState<ResourceUsage[]>([]);

  const fetchDashboard = useCallback(async () => {
    try {
      setLoading(true);
      setError(null);
      const res = await fetch(`${API_URL}/api/admin/dashboard`, {
        headers: { Authorization: `Bearer ${token}` },
      });
      if (!res.ok) throw new Error("Gagal memuat data dashboard");
      const json = await res.json();
      const data = json.data || json;

      setStats({
        totalUsers: data.totalUsers ?? 0,
        activeClasses: data.activeClasses ?? 0,
        modulesPublished: data.modulesPublished ?? 0,
        submissionsToday: data.submissionsToday ?? 0,
        userGrowth: data.userGrowth ?? "0",
      });
      setProgressData(data.progressData ?? []);
      setActivities(data.activities ?? []);
      setOnlineStudents(data.onlineStudents ?? []);
      setResources(data.resources ?? []);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Terjadi kesalahan");
    } finally {
      setLoading(false);
    }
  }, [token]);

  useEffect(() => {
    setMounted(true);
    fetchDashboard();
    const interval = setInterval(fetchDashboard, 30000);
    return () => clearInterval(interval);
  }, [fetchDashboard]);

  if (loading) {
    return (
      <div className="space-y-6">
        <div className="h-8 w-48 bg-gray-200 rounded animate-pulse" />
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
          {[...Array(4)].map((_, i) => (
            <div key={i} className="bg-white rounded-xl border border-gray-200 p-5">
              <div className="h-4 w-24 bg-gray-200 rounded animate-pulse mb-3" />
              <div className="h-8 w-16 bg-gray-200 rounded animate-pulse" />
            </div>
          ))}
        </div>
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          <div className="bg-white rounded-xl border border-gray-200 p-5 h-80">
            <div className="h-full bg-gray-100 rounded animate-pulse" />
          </div>
          <div className="bg-white rounded-xl border border-gray-200 p-5 h-80">
            <div className="h-full bg-gray-100 rounded animate-pulse" />
          </div>
        </div>
      </div>
    );
  }

  if (error) {
    return (
      <div className="flex flex-col items-center justify-center py-20">
        <div className="w-16 h-16 bg-red-100 rounded-full flex items-center justify-center mb-4">
          <Activity className="w-8 h-8 text-aws-red" />
        </div>
        <p className="text-gray-500 mb-4">{error}</p>
        <button
          onClick={fetchDashboard}
          className="flex items-center gap-2 px-4 py-2 bg-aws-orange text-white rounded-lg hover:bg-aws-orange-dark transition-colors"
        >
          <RefreshCw className="w-4 h-4" />
          Muat Ulang
        </button>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {toast && <Toast message={toast.message} type={toast.type} onClose={() => setToast(null)} />}

      <div>
        <h1 className="text-2xl font-bold text-gray-900">Dashboard Admin</h1>
        <p className="text-sm text-gray-500 mt-1">Overview aktivitas pembelajaran SIMAWS-SMK</p>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
        <StatCard
          title="Total Pengguna"
          value={stats.totalUsers}
          change={stats.userGrowth}
          icon={<Users className="w-6 h-6 text-white" />}
          color="bg-aws-blue"
        />
        <StatCard
          title="Kelas Aktif"
          value={stats.activeClasses}
          icon={<GraduationCap className="w-6 h-6 text-white" />}
          color="bg-aws-green"
        />
        <StatCard
          title="Modul Published"
          value={stats.modulesPublished}
          icon={<BookOpen className="w-6 h-6 text-white" />}
          color="bg-aws-purple"
        />
        <StatCard
          title="Pengumpulan Hari Ini"
          value={stats.submissionsToday}
          icon={<ClipboardList className="w-6 h-6 text-white" />}
          color="bg-aws-orange"
        />
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="bg-white rounded-xl border border-gray-200 p-5">
          <h2 className="text-lg font-semibold text-gray-900 mb-4">Progress Siswa</h2>
          {progressData.length > 0 ? (
            mounted ? (
              <ResponsiveContainer width="100%" height={300}>
                <BarChart data={progressData} margin={{ top: 5, right: 20, bottom: 5, left: 0 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#f0f0f0" />
                  <XAxis dataKey="name" tick={{ fontSize: 12 }} stroke="#9CA3AF" />
                  <YAxis domain={[0, 100]} tick={{ fontSize: 12 }} stroke="#9CA3AF" unit="%" />
                  <Tooltip
                    contentStyle={{
                      borderRadius: "8px",
                      border: "1px solid #e5e7eb",
                      boxShadow: "0 4px 12px rgba(0,0,0,0.1)",
                    }}
                    formatter={(value: number) => [`${value}%`, "Completion Rate"]}
                  />
                  <Bar dataKey="rate" fill="#FF9900" radius={[4, 4, 0, 0]} maxBarSize={40} />
                </BarChart>
              </ResponsiveContainer>
            ) : (
              <div className="h-[300px] bg-gray-100 rounded animate-pulse" />
            )
          ) : (
            <div className="flex flex-col items-center justify-center h-[300px] text-gray-400">
                      <BarChart3 className="w-12 h-12 mb-2" />
              <p className="text-sm">Belum ada data progress</p>
            </div>
          )}
        </div>

        <div className="bg-white rounded-xl border border-gray-200 p-5">
          <h2 className="text-lg font-semibold text-gray-900 mb-4">Aktivitas Terkini</h2>
          <div className="space-y-3 max-h-[300px] overflow-y-auto">
            {activities.length > 0 ? (
              activities.map((act) => (
                <div key={act.id} className="flex items-start gap-3 p-2 rounded-lg hover:bg-gray-50 transition-colors">
                  <div className="w-2 h-2 mt-2 rounded-full bg-aws-green flex-shrink-0" />
                  <div className="flex-1 min-w-0">
                    <p className="text-sm text-gray-900">
                      <span className="font-medium">{act.user}</span>{" "}
                      {act.action}{" "}
                      <span className="font-medium text-aws-orange">{act.target}</span>
                    </p>
                    <p className="text-xs text-gray-400 mt-0.5">{act.time}</p>
                  </div>
                </div>
              ))
            ) : (
              <div className="flex flex-col items-center justify-center h-[200px] text-gray-400">
                <Activity className="w-8 h-8 mb-2" />
                <p className="text-sm">Belum ada aktivitas</p>
              </div>
            )}
          </div>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="bg-white rounded-xl border border-gray-200 p-5">
          <div className="flex items-center justify-between mb-4">
            <h2 className="text-lg font-semibold text-gray-900">Siswa Online</h2>
            <span className="text-xs text-aws-green bg-green-50 px-2 py-1 rounded-full font-medium">
              {onlineStudents.length} online
            </span>
          </div>
          <div className="space-y-3">
            {onlineStudents.length > 0 ? (
              onlineStudents.map((s) => (
                <div key={s.id} className="flex items-center gap-3 p-2.5 rounded-lg hover:bg-gray-50 transition-colors">
                  <div className="relative flex-shrink-0">
                    <div className="w-8 h-8 bg-aws-dark rounded-full flex items-center justify-center text-white text-xs font-medium">
                      {s.name.charAt(0)}
                    </div>
                    <div className="absolute -bottom-0.5 -right-0.5 w-3 h-3 bg-aws-green border-2 border-white rounded-full" />
                  </div>
                  <div className="flex-1 min-w-0">
                    <p className="text-sm font-medium text-gray-900 truncate">{s.name}</p>
                    <p className="text-xs text-gray-400 truncate">{s.currentActivity}</p>
                  </div>
                  <span className="text-xs text-gray-400 flex-shrink-0">{s.class}</span>
                </div>
              ))
            ) : (
              <div className="flex flex-col items-center justify-center py-8 text-gray-400">
                <Wifi className="w-8 h-8 mb-2" />
                <p className="text-sm">Tidak ada siswa online</p>
              </div>
            )}
          </div>
        </div>

        <div className="bg-white rounded-xl border border-gray-200 p-5">
          <h2 className="text-lg font-semibold text-gray-900 mb-4">Penggunaan Resource</h2>
          <div className="space-y-5">
            {resources.map((r, i) => (
              <div key={i}>
                <div className="flex items-center justify-between mb-1.5">
                  <p className="text-sm text-gray-700">{r.label}</p>
                  <p className="text-sm font-medium text-gray-900">
                    {r.used}/{r.total}
                    <span className="text-gray-400 text-xs ml-1">
                      ({Math.round((r.used / (r.total || 1)) * 100)}%)
                    </span>
                  </p>
                </div>
                <div className="w-full h-2.5 bg-gray-100 rounded-full overflow-hidden">
                  <div
                    className={cn("h-full rounded-full transition-all duration-500", r.color)}
                    style={{ width: `${(r.used / (r.total || 1)) * 100}%` }}
                  />
                </div>
              </div>
            ))}
            {resources.length === 0 && (
              <div className="flex flex-col items-center justify-center py-8 text-gray-400">
                <HardDrive className="w-8 h-8 mb-2" />
                <p className="text-sm">Belum ada data resource</p>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
