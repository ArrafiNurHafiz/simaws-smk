"use client";

import { useEffect, useState, useCallback } from "react";
import { useRouter } from "next/navigation";
import { useAuthStore } from "@/stores/authStore";
import { Toast, showToast, type ToastType } from "@/components/shared/Toast";
import { cn } from "@/lib/utils";
import {
  ArrowLeft, Bell, CheckCheck, Trash2, AlertCircle,
  RefreshCw, Loader2, Clock, FileCheck, Award, Info,
} from "lucide-react";
import Link from "next/link";

const API_URL = process.env.NEXT_PUBLIC_API_URL || "http://localhost:3000";

interface NotificationItem {
  id: string;
  title: string;
  message: string;
  isRead: boolean;
  createdAt: string;
}

const iconMap: Record<string, React.ReactNode> = {
  tugas: <FileCheck className="w-4 h-4 text-blue-500" />,
  nilai: <Award className="w-4 h-4 text-green-500" />,
  pengumuman: <Info className="w-4 h-4 text-orange-500" />,
};

export default function NotificationsPage() {
  const router = useRouter();
  const { token, isAuthenticated } = useAuthStore();
  const [mounted, setMounted] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [notifications, setNotifications] = useState<NotificationItem[]>([]);
  const [toast, setToast] = useState<{ message: string; type: ToastType } | null>(null);
  const [updatingId, setUpdatingId] = useState<string | null>(null);

  const fetchNotifications = useCallback(async () => {
    if (!token) return;
    setLoading(true);
    setError(null);
    try {
      const res = await fetch(`${API_URL}/api/notifications`, {
        headers: { Authorization: `Bearer ${token}` },
      });
      if (!res.ok) throw new Error("Gagal memuat notifikasi");
      const json = await res.json();
      setNotifications(json.data?.notifications ?? json.data ?? []);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Terjadi kesalahan");
    } finally {
      setLoading(false);
    }
  }, [token]);

  useEffect(() => { setMounted(true); }, []);

  useEffect(() => {
    if (!mounted || typeof window === "undefined") return;
    if (!isAuthenticated) { router.push("/login"); return; }
    fetchNotifications();
  }, [isAuthenticated, router, mounted, fetchNotifications]);

  const markAsRead = async (id: string) => {
    if (!token) return;
    setUpdatingId(id);
    try {
      const res = await fetch(`${API_URL}/api/notifications/${id}`, {
        method: "PATCH",
        headers: { Authorization: `Bearer ${token}` },
      });
      if (!res.ok) throw new Error("Gagal");
      setNotifications((prev) => prev.map((n) => (n.id === id ? { ...n, isRead: true } : n)));
    } catch {
      showToast(setToast, "Gagal memperbarui notifikasi", "error");
    } finally {
      setUpdatingId(null);
    }
  };

  const markAllAsRead = async () => {
    if (!token) return;
    try {
      const res = await fetch(`${API_URL}/api/notifications/read-all`, {
        method: "PATCH",
        headers: { Authorization: `Bearer ${token}` },
      });
      if (!res.ok) throw new Error("Gagal");
      setNotifications((prev) => prev.map((n) => ({ ...n, isRead: true })));
      showToast(setToast, "Semua notifikasi telah dibaca", "success");
    } catch {
      showToast(setToast, "Gagal memperbarui", "error");
    }
  };

  const deleteNotification = async (id: string) => {
    if (!token) return;
    try {
      const res = await fetch(`${API_URL}/api/notifications/${id}`, {
        method: "DELETE",
        headers: { Authorization: `Bearer ${token}` },
      });
      if (!res.ok) throw new Error("Gagal");
      setNotifications((prev) => prev.filter((n) => n.id !== id));
    } catch {
      showToast(setToast, "Gagal menghapus notifikasi", "error");
    }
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

  const unreadCount = notifications.filter((n) => !n.isRead).length;

  if (!mounted || !isAuthenticated) return null;

  return (
    <div className="max-w-3xl mx-auto space-y-6">
      {toast && <Toast message={toast.message} type={toast.type} onClose={() => setToast(null)} />}

      <div className="flex items-center justify-between">
        <div className="flex items-center gap-4">
          <Link href="/" className="p-2 hover:bg-gray-100 rounded-lg transition-colors">
            <ArrowLeft className="w-5 h-5" />
          </Link>
          <div>
            <h1 className="text-2xl font-bold text-gray-900">Notifikasi</h1>
            <p className="text-gray-500 mt-1">
              {unreadCount > 0 ? `${unreadCount} belum dibaca` : "Semua sudah dibaca"}
            </p>
          </div>
        </div>
        {unreadCount > 0 && (
          <button onClick={markAllAsRead}
            className="flex items-center gap-2 px-4 py-2 text-sm font-medium text-aws-orange hover:bg-orange-50 rounded-lg transition-colors">
            <CheckCheck className="w-4 h-4" /> Tandai Semua Dibaca
          </button>
        )}
      </div>

      {loading ? (
        <div className="space-y-3 animate-pulse">
          {[1, 2, 3, 4, 5].map((i) => (
            <div key={i} className="h-24 bg-gray-200 rounded-xl" />
          ))}
        </div>
      ) : error ? (
        <div className="flex flex-col items-center py-16 gap-4">
          <AlertCircle className="w-12 h-12 text-red-400" />
          <p className="text-gray-600">{error}</p>
          <button onClick={fetchNotifications} className="flex items-center gap-2 px-6 py-3 bg-aws-orange text-white rounded-xl font-medium">
            <RefreshCw className="w-4 h-4" /> Coba Lagi
          </button>
        </div>
      ) : notifications.length === 0 ? (
        <div className="bg-white rounded-2xl border border-gray-200 p-12 text-center">
          <Bell className="w-16 h-16 text-gray-300 mx-auto mb-4" />
          <h3 className="text-lg font-semibold text-gray-700 mb-2">Tidak Ada Notifikasi</h3>
          <p className="text-gray-500">Notifikasi akan muncul saat ada tugas baru, nilai, atau pengumuman.</p>
        </div>
      ) : (
        <div className="space-y-2">
          {notifications.map((n) => (
            <div key={n.id}
              className={cn(
                "bg-white rounded-xl border p-4 transition-all hover:shadow-sm",
                !n.isRead ? "border-orange-200 bg-orange-50/30" : "border-gray-200"
              )}>
              <div className="flex items-start gap-3">
                <div className={cn(
                  "w-2 h-2 rounded-full mt-2 flex-shrink-0",
                  n.isRead ? "bg-gray-300" : "bg-aws-orange"
                )} />
                <div className="flex-1 min-w-0">
                  <div className="flex items-start justify-between gap-4">
                    <div>
                      <p className={cn("text-sm", n.isRead ? "text-gray-600" : "text-gray-900 font-semibold")}>
                        {n.title}
                      </p>
                      <p className="text-xs text-gray-500 mt-0.5">{n.message}</p>
                    </div>
                    <div className="flex items-center gap-1 flex-shrink-0">
                      {!n.isRead && (
                        <button onClick={() => markAsRead(n.id)} disabled={updatingId === n.id}
                          className="p-1.5 hover:bg-gray-100 rounded-lg transition-colors"
                          title="Tandai dibaca">
                          {updatingId === n.id ? <Loader2 className="w-4 h-4 animate-spin" /> : <CheckCheck className="w-4 h-4 text-gray-400" />}
                        </button>
                      )}
                      <button onClick={() => deleteNotification(n.id)}
                        className="p-1.5 hover:bg-red-50 rounded-lg transition-colors"
                        title="Hapus">
                        <Trash2 className="w-4 h-4 text-gray-400 hover:text-red-500" />
                      </button>
                    </div>
                  </div>
                  <p className="text-xs text-gray-400 mt-1.5 flex items-center gap-1">
                    <Clock className="w-3 h-3" /> {timeAgo(n.createdAt)}
                  </p>
                </div>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
