"use client";

import { useEffect, useState, useCallback } from "react";
import { useRouter } from "next/navigation";
import { useAuthStore } from "@/stores/authStore";
import { useAppStore } from "@/stores/appStore";
import { Toast, showToast, type ToastType } from "@/components/shared/Toast";
import { cn } from "@/lib/utils";
import {
  Clock,
  CheckCircle,
  Star,
  Flame,
  BookOpen,
  Activity,
  Award,
  HardDrive,
  Server,
  Terminal,
  ChevronRight,
  AlertCircle,
  RefreshCw,
  Loader2,
  Bell,
  User,
  FileText,
  Zap,
  Database,
  Container,
  BarChart3,
} from "lucide-react";

const API_URL = process.env.NEXT_PUBLIC_API_URL || "http://localhost:3000";

interface StatCard {
  label: string;
  value: string | number;
  icon: React.ReactNode;
  bgColor: string;
  textColor: string;
}

interface ProgressArea {
  name: string;
  level: string;
  percentage: number;
  modules: { name: string; progress: number }[];
}

interface ActivityItem {
  type: "tugas" | "modul" | "badge";
  title: string;
  timestamp: string;
}

interface ResourceUsage {
  storageUsed: number;
  storageTotal: number;
  instancesActive: number;
  instancesMax: number;
  containersActive: number;
  containersMax: number;
}

interface Notification {
  id: string;
  title: string;
  message: string;
  createdAt: string;
  read: boolean;
}

export default function StudentDashboardPage() {
  const router = useRouter();
  const { user, token, isAuthenticated } = useAuthStore();
  const { liteMode } = useAppStore();
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [toast, setToast] = useState<{ message: string; type: ToastType } | null>(null);

  const [stats, setStats] = useState({ pendingTasks: 0, completedTasks: 0, avgScore: 0, streak: 0 });
  const [progressAreas, setProgressAreas] = useState<ProgressArea[]>([]);
  const [activities, setActivities] = useState<ActivityItem[]>([]);
  const [resources, setResources] = useState<ResourceUsage>({ storageUsed: 0, storageTotal: 5, instancesActive: 0, instancesMax: 3, containersActive: 0, containersMax: 2 });
  const [notifications, setNotifications] = useState<Notification[]>([]);

  const fetchDashboard = useCallback(async () => {
    if (!token) return;
    setLoading(true);
    setError(null);
    try {
      const res = await fetch(`${API_URL}/api/student/dashboard`, {
        headers: { Authorization: `Bearer ${token}` },
      });
      if (!res.ok) throw new Error("Gagal memuat data dashboard");
      const json = await res.json();
      if (json.data) {
        setStats({
          pendingTasks: json.data.pendingTasks ?? 0,
          completedTasks: json.data.completedTasks ?? 0,
          avgScore: json.data.avgScore ?? 0,
          streak: json.data.streak ?? 0,
        });
        setProgressAreas(json.data.progressAreas ?? []);
        setActivities(json.data.activities ?? []);
        setResources((prev) => json.data?.resources ?? prev);
      }
    } catch (e) {
      setError(e instanceof Error ? e.message : "Terjadi kesalahan");
    } finally {
      setLoading(false);
    }
  }, [token]);

  const fetchNotifications = useCallback(async () => {
    if (!token) return;
    try {
      const res = await fetch(`${API_URL}/api/notifications`, {
        headers: { Authorization: `Bearer ${token}` },
      });
      if (res.ok) {
        const json = await res.json();
        setNotifications(json.data?.notifications ?? json.data ?? []);
      }
    } catch {}
  }, [token]);

  useEffect(() => {
    if (!isAuthenticated || !token) {
      router.push("/login");
      return;
    }
    fetchDashboard();
    fetchNotifications();
  }, [isAuthenticated, token, router, fetchDashboard, fetchNotifications]);

  const markNotificationRead = async (id: string) => {
    if (!token) return;
    try {
      await fetch(`${API_URL}/api/notifications/${id}/read`, {
        method: "PATCH",
        headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
      });
      setNotifications((prev) => prev.map((n) => (n.id === id ? { ...n, read: true } : n)));
    } catch {}
  };

  const timeAgo = (dateStr: string) => {
    if (!dateStr) return "-";
    const date = new Date(dateStr);
    if (isNaN(date.getTime())) return "-";
    const diff = Date.now() - date.getTime();
    const mins = Math.floor(diff / 60000);
    if (mins < 1) return "baru saja";
    if (mins < 60) return `${mins} menit lalu`;
    const hours = Math.floor(mins / 60);
    if (hours < 24) return `${hours} jam lalu`;
    const days = Math.floor(hours / 24);
    if (days < 7) return `${days} hari lalu`;
    return new Date(dateStr).toLocaleDateString("id-ID");
  };

  if (!isAuthenticated || !token) return null;

  const statCards: StatCard[] = [
    { label: "Tugas Tertunda", value: stats.pendingTasks, icon: <Clock className="w-5 h-5" />, bgColor: "bg-orange-50 border-orange-200", textColor: "text-orange-600" },
    { label: "Tugas Selesai", value: stats.completedTasks, icon: <CheckCircle className="w-5 h-5" />, bgColor: "bg-green-50 border-green-200", textColor: "text-green-600" },
    { label: "Nilai Rata-rata", value: `${stats.avgScore}%`, icon: <Star className="w-5 h-5" />, bgColor: "bg-blue-50 border-blue-200", textColor: "text-blue-600" },
    { label: "Streak Belajar", value: `${stats.streak} hari`, icon: <Flame className="w-5 h-5" />, bgColor: "bg-red-50 border-red-200", textColor: "text-red-600" },
  ];

  const activityIcon = (type: string) => {
    switch (type) {
      case "tugas": return <CheckCircle className="w-4 h-4 text-green-500" />;
      case "modul": return <BookOpen className="w-4 h-4 text-blue-500" />;
      case "badge": return <Award className="w-4 h-4 text-yellow-500" />;
      default: return <Activity className="w-4 h-4 text-gray-400" />;
    }
  };

  const activityText = (item: ActivityItem) => {
    switch (item.type) {
      case "tugas": return `Menyelesaikan tugas ${item.title}`;
      case "modul": return `Memulai modul ${item.title}`;
      case "badge": return `Mendapatkan badge ${item.title}`;
      default: return item.title;
    }
  };

  if (loading) {
    return (
      <div className="space-y-6 animate-pulse">
        <div className="h-8 w-64 bg-gray-200 rounded-lg" />
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          {[1, 2, 3, 4].map((i) => (
            <div key={i} className="h-28 bg-gray-200 rounded-xl" />
          ))}
        </div>
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          <div className="h-64 bg-gray-200 rounded-xl" />
          <div className="h-64 bg-gray-200 rounded-xl" />
        </div>
      </div>
    );
  }

  if (error) {
    return (
      <div className="flex flex-col items-center justify-center min-h-[60vh] gap-4">
        <AlertCircle className="w-12 h-12 text-red-400" />
        <p className="text-gray-600 text-lg">{error}</p>
        <button
          onClick={fetchDashboard}
          className="flex items-center gap-2 px-6 py-3 bg-aws-orange text-white rounded-xl font-medium hover:bg-aws-orange/90 transition-colors"
        >
          <RefreshCw className="w-4 h-4" />
          Coba Lagi
        </button>
      </div>
    );
  }

  const isNewUser = stats.pendingTasks === 0 && stats.completedTasks === 0 && progressAreas.length === 0;

  return (
    <div className="max-w-7xl mx-auto space-y-8">
      {toast && <Toast message={toast.message} type={toast.type} onClose={() => setToast(null)} />}

      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold text-gray-900">
            Selamat datang, {user?.name || "Siswa"}!
          </h1>
          <p className="text-gray-500 mt-1">Semangat belajar hari ini</p>
        </div>
      </div>

      {isNewUser ? (
        <div className="bg-gradient-to-r from-aws-orange/10 via-orange-50 to-amber-50 rounded-2xl p-8 border border-orange-200 text-center">
          <div className="text-5xl mb-4">🎉</div>
          <h2 className="text-xl font-bold text-gray-900 mb-2">Selamat Bergabung di SIMAWS!</h2>
          <p className="text-gray-600 max-w-md mx-auto mb-6">
            Kamu bisa mulai belajar Linux dan AWS. Yuk kerjakan tugas pertamamu!
          </p>
          <div className="flex gap-3 justify-center">
            <button
              onClick={() => router.push("/student/modules")}
              className="px-6 py-3 bg-aws-orange text-white rounded-xl font-medium hover:bg-aws-orange/90 transition-colors"
            >
              Mulai Belajar
            </button>
            <button
              onClick={() => router.push("/student/assignments")}
              className="px-6 py-3 bg-white text-gray-700 border border-gray-300 rounded-xl font-medium hover:bg-gray-50 transition-colors"
            >
              Lihat Tugas
            </button>
          </div>
        </div>
      ) : null}

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        {statCards.map((stat) => (
          <div
            key={stat.label}
            className={cn("rounded-xl border p-5 transition-all hover:shadow-md", stat.bgColor)}
          >
            <div className="flex items-center justify-between mb-3">
              <span className="text-sm font-medium text-gray-600">{stat.label}</span>
              <div className={cn("p-2 rounded-lg", stat.textColor.replace("text-", "bg-").replace("600", "100"))}>
                {stat.icon}
              </div>
            </div>
            <p className={cn("text-2xl font-bold", stat.textColor)}>{stat.value}</p>
          </div>
        ))}
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="bg-white rounded-xl border border-gray-200 p-6">
          <h2 className="text-lg font-semibold text-gray-900 mb-4 flex items-center gap-2">
            <BarChart3 className="w-5 h-5 text-aws-orange" />
            Progress Belajar
          </h2>
          {progressAreas.length === 0 ? (
            <div className="text-center py-8 text-gray-400">
              <BookOpen className="w-10 h-10 mx-auto mb-2 opacity-50" />
              <p className="text-sm">Belum ada data progress</p>
              <button
                onClick={() => router.push("/student/modules")}
                className="mt-3 text-sm text-aws-orange hover:underline"
              >
                Mulai modul pertama
              </button>
            </div>
          ) : (
            <div className="space-y-5">
              {progressAreas.map((area) => (
                <div key={area.name}>
                  <div className="flex items-center justify-between mb-2">
                    <span className="text-sm font-medium text-gray-700">{area.name}</span>
                    <span className="text-xs text-gray-500">{area.level}</span>
                  </div>
                  <div className="w-full h-2 bg-gray-100 rounded-full overflow-hidden">
                    <div
                      className="h-full bg-gradient-to-r from-aws-orange to-orange-400 rounded-full transition-all duration-500"
                      style={{ width: `${area.percentage}%` }}
                    />
                  </div>
                  <p className="text-xs text-gray-400 mt-1">{area.percentage}% selesai</p>
                  {area.modules.length > 0 && (
                    <div className="mt-2 space-y-1.5 pl-2 border-l-2 border-gray-100">
                      {area.modules.map((mod) => (
                        <div key={mod.name} className="flex items-center gap-2">
                          <div className="w-1.5 h-1.5 rounded-full bg-gray-300" />
                          <span className="text-xs text-gray-500">{mod.name}</span>
                          <span className="text-xs text-gray-400 ml-auto">{mod.progress}%</span>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              ))}
            </div>
          )}
        </div>

        <div className="bg-white rounded-xl border border-gray-200 p-6">
          <h2 className="text-lg font-semibold text-gray-900 mb-4 flex items-center gap-2">
            <Activity className="w-5 h-5 text-aws-orange" />
            Aktivitas Terbaru
          </h2>
          {activities.length === 0 ? (
            <div className="text-center py-8 text-gray-400">
              <Activity className="w-10 h-10 mx-auto mb-2 opacity-50" />
              <p className="text-sm">Belum ada aktivitas</p>
              <p className="text-xs text-gray-300 mt-1">Aktivitas akan muncul setelah kamu mulai belajar</p>
            </div>
          ) : (
            <div className="space-y-0">
              {activities.map((item, i) => (
                <div key={i} className="flex items-start gap-3 py-3 border-b border-gray-50 last:border-0">
                  <div className="p-1.5 rounded-full bg-gray-50 mt-0.5">
                    {activityIcon(item.type)}
                  </div>
                  <div className="flex-1 min-w-0">
                    <p className="text-sm text-gray-700">{activityText(item)}</p>
                    <p className="text-xs text-gray-400 mt-0.5">{timeAgo(item.timestamp)}</p>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="bg-white rounded-xl border border-gray-200 p-6">
          <h2 className="text-lg font-semibold text-gray-900 mb-4 flex items-center gap-2">
            <HardDrive className="w-5 h-5 text-aws-orange" />
            Resource Saya
          </h2>
          <div className="space-y-4">
            <div className="flex items-center justify-between p-3 bg-gray-50 rounded-lg">
              <div className="flex items-center gap-3">
                <Database className="w-5 h-5 text-blue-500" />
                <div>
                  <p className="text-sm font-medium text-gray-700">Storage S3</p>
                  <p className="text-xs text-gray-400">{resources.storageUsed} GB / {resources.storageTotal} GB</p>
                </div>
              </div>
              <div className="w-20">
                <div className="w-full h-1.5 bg-gray-200 rounded-full">
                  <div
                    className="h-full bg-blue-500 rounded-full"
                    style={{ width: `${(resources.storageUsed / resources.storageTotal) * 100}%` }}
                  />
                </div>
              </div>
            </div>
            <div className="flex items-center justify-between p-3 bg-gray-50 rounded-lg">
              <div className="flex items-center gap-3">
                <Server className="w-5 h-5 text-green-500" />
                <div>
                  <p className="text-sm font-medium text-gray-700">Instance EC2 Aktif</p>
                  <p className="text-xs text-gray-400">{resources.instancesActive} / {resources.instancesMax}</p>
                </div>
              </div>
              <div className="w-20">
                <div className="w-full h-1.5 bg-gray-200 rounded-full">
                  <div
                    className="h-full bg-green-500 rounded-full"
                    style={{ width: `${(resources.instancesActive / resources.instancesMax) * 100}%` }}
                  />
                </div>
              </div>
            </div>
            <div className="flex items-center justify-between p-3 bg-gray-50 rounded-lg">
              <div className="flex items-center gap-3">
                <Terminal className="w-5 h-5 text-purple-500" />
                <div>
                  <p className="text-sm font-medium text-gray-700">Container Linux</p>
                  <p className="text-xs text-gray-400">{resources.containersActive} / {resources.containersMax}</p>
                </div>
              </div>
              <div className="w-20">
                <div className="w-full h-1.5 bg-gray-200 rounded-full">
                  <div
                    className="h-full bg-purple-500 rounded-full"
                    style={{ width: `${(resources.containersActive / resources.containersMax) * 100}%` }}
                  />
                </div>
              </div>
            </div>
          </div>
        </div>

        <div className="bg-white rounded-xl border border-gray-200 p-6">
          <div className="flex items-center justify-between mb-4">
            <h2 className="text-lg font-semibold text-gray-900 flex items-center gap-2">
              <Bell className="w-5 h-5 text-aws-orange" />
              Notifikasi
            </h2>
            <button
              onClick={() => router.push("/notifications")}
              className="text-sm text-aws-orange hover:underline flex items-center gap-1"
            >
              Lihat Semua
              <ChevronRight className="w-3 h-3" />
            </button>
          </div>
          {notifications.length === 0 ? (
            <div className="text-center py-8 text-gray-400">
              <Bell className="w-10 h-10 mx-auto mb-2 opacity-50" />
              <p className="text-sm">Tidak ada notifikasi</p>
            </div>
          ) : (
            <div className="space-y-1">
              {notifications.slice(0, 5).map((notif) => (
                <button
                  key={notif.id}
                  onClick={() => markNotificationRead(notif.id)}
                  className={cn(
                    "w-full text-left p-3 rounded-lg transition-colors flex items-start gap-3",
                    notif.read ? "opacity-60" : "bg-orange-50 hover:bg-orange-100"
                  )}
                >
                  <div className={cn("w-2 h-2 rounded-full mt-1.5 flex-shrink-0", notif.read ? "bg-gray-300" : "bg-aws-orange")} />
                  <div className="flex-1 min-w-0">
                    <p className={cn("text-sm", notif.read ? "text-gray-500" : "text-gray-900 font-medium")}>
                      {notif.title}
                    </p>
                    <p className="text-xs text-gray-400 mt-0.5 line-clamp-1">{notif.message}</p>
                    <p className="text-xs text-gray-300 mt-0.5">{timeAgo(notif.createdAt)}</p>
                  </div>
                </button>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}


