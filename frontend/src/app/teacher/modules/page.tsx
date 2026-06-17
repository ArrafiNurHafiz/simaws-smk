"use client";

import { useEffect, useState, useCallback } from "react";
import { useRouter } from "next/navigation";
import { useAuthStore } from "@/stores/authStore";
import { Toast, ToastType } from "@/components/shared/Toast";
import { cn } from "@/lib/utils";
import {
  BookOpen, Plus, RefreshCw, AlertCircle, Eye,
  Trash2, FileText, ToggleRight, ToggleLeft,
} from "lucide-react";

const API_URL = process.env.NEXT_PUBLIC_API_URL || "http://localhost:3000";

interface ModuleItem {
  id: string;
  title: string;
  description: string;
  level: number;
  order: number;
  isPublished: boolean;
  classId?: string;
  prerequisiteTitle?: string;
}

export default function TeacherModulesPage() {
  const router = useRouter();
  const { token, isAuthenticated } = useAuthStore();
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  interface ClassInfo { id: string; name: string; }
  const [modules, setModules] = useState<ModuleItem[]>([]);
  const [classMap, setClassMap] = useState<Record<string, string>>({});
  const [toast, setToast] = useState<{ message: string; type: ToastType } | null>(null);

  const fetchModules = useCallback(async () => {
    if (!token) return;
    setLoading(true);
    setError(null);
    try {
      const [modRes, clsRes] = await Promise.all([
        fetch(`${API_URL}/api/modules`, { headers: { Authorization: `Bearer ${token}` } }),
        fetch(`${API_URL}/api/admin/classes`, { headers: { Authorization: `Bearer ${token}` } }),
      ]);
      if (!modRes.ok) throw new Error("Gagal memuat modul");
      const modJson = await modRes.json();
      let allModules = modJson.data ?? [];

      if (clsRes.ok) {
        const clsJson = await clsRes.json();
        const classes = clsJson.data?.classes ?? [];
        const clsMap: Record<string, string> = {};
        const teacherClassIds = new Set(classes.map((c: any) => { clsMap[c.id] = c.name; return c.id; }));
        setClassMap(clsMap);
        allModules = allModules.filter((m: any) => !m.classId || teacherClassIds.has(m.classId));
      }

      setModules(allModules);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Terjadi kesalahan");
    } finally {
      setLoading(false);
    }
  }, [token]);

  useEffect(() => {
    if (!isAuthenticated || !token) { router.push("/login"); return; }
    fetchModules();
  }, [isAuthenticated, token, router, fetchModules]);

  const handleDelete = async (id: string) => {
    if (!confirm("Hapus modul ini?")) return;
    try {
      const res = await fetch(`${API_URL}/api/modules/${id}`, {
        method: "DELETE",
        headers: { Authorization: `Bearer ${token}` },
      });
      if (!res.ok) throw new Error("Gagal menghapus modul");
      setModules((prev) => prev.filter((m) => m.id !== id));
      setToast({ message: "Modul berhasil dihapus", type: "success" });
    } catch (e) {
      setToast({ message: e instanceof Error ? e.message : "Gagal menghapus modul", type: "error" });
    }
  };

  const handleTogglePublish = async (mod: ModuleItem) => {
    try {
      const res = await fetch(`${API_URL}/api/modules/${mod.id}/publish`, {
        method: "POST",
        headers: { Authorization: `Bearer ${token}` },
      });
      if (!res.ok) throw new Error("Gagal mengubah status");
      setModules((prev) => prev.map((m) => (m.id === mod.id ? { ...m, isPublished: !m.isPublished } : m)));
      setToast({ message: `Modul ${mod.isPublished ? "diarsipkan" : "dipublikasikan"}`, type: "success" });
    } catch (e) {
      setToast({ message: e instanceof Error ? e.message : "Gagal mengubah status", type: "error" });
    }
  };

  if (!isAuthenticated || !token) return null;

  return (
    <div className="max-w-5xl mx-auto space-y-6">
      {toast && <Toast message={toast.message} type={toast.type} onClose={() => setToast(null)} />}

      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold text-gray-900">Modul Belajar</h1>
          <p className="text-gray-500 mt-1">Kelola modul pembelajaran untuk kelas</p>
        </div>
        <button
          onClick={() => router.push("/teacher/modules/create")}
          className="flex items-center gap-2 px-4 py-2 bg-aws-orange text-white rounded-lg hover:bg-aws-orange/90 transition-colors text-sm font-medium"
        >
          <Plus className="w-4 h-4" /> Buat Modul Baru
        </button>
      </div>

      {loading ? (
        <div className="space-y-3 animate-pulse">
          {[1, 2, 3].map((i) => (
            <div key={i} className="h-20 bg-gray-200 rounded-xl" />
          ))}
        </div>
      ) : error ? (
        <div className="flex flex-col items-center py-16 gap-4">
          <AlertCircle className="w-12 h-12 text-red-400" />
          <p className="text-gray-600">{error}</p>
          <button onClick={fetchModules} className="flex items-center gap-2 px-6 py-3 bg-aws-orange text-white rounded-xl font-medium">
            <RefreshCw className="w-4 h-4" /> Coba Lagi
          </button>
        </div>
      ) : modules.length === 0 ? (
        <div className="bg-white rounded-2xl border border-gray-200 p-12 text-center">
          <BookOpen className="w-16 h-16 text-gray-300 mx-auto mb-4" />
          <h3 className="text-lg font-semibold text-gray-700 mb-2">Belum Ada Modul</h3>
          <p className="text-gray-500">Klik &quot;Buat Modul Baru&quot; untuk membuat modul.</p>
        </div>
      ) : (
        <div className="space-y-3">
          {modules.map((mod) => (
            <div
              key={mod.id}
              className="bg-white rounded-xl border border-gray-200 p-5 hover:border-aws-orange/30 hover:shadow-md transition-all"
            >
              <div className="flex items-start justify-between gap-4">
                <div className="flex-1 min-w-0">
                  <div className="flex items-center gap-2 mb-1">
                    <h3 className="text-sm font-semibold text-gray-900">{mod.title}</h3>
                    <span className="px-2 py-0.5 text-xs font-medium rounded-full bg-blue-50 text-blue-600 border border-blue-200">
                      Level {mod.level}
                    </span>
                    {!mod.isPublished && (
                      <span className="px-2 py-0.5 text-xs font-medium rounded-full bg-gray-100 text-gray-500 border border-gray-200">
                        Draft
                      </span>
                    )}
                    {mod.classId && classMap[mod.classId] && (
                      <span className="px-2 py-0.5 text-xs font-medium rounded-full bg-green-50 text-green-600 border border-green-200">
                        {classMap[mod.classId]}
                      </span>
                    )}
                  </div>
                  <p className="text-sm text-gray-500 truncate">{mod.description}</p>
                  {mod.prerequisiteTitle && (
                    <p className="text-xs text-gray-400 mt-1">Prasyarat: {mod.prerequisiteTitle}</p>
                  )}
                </div>
                <div className="flex items-center gap-1">
                  <button
                    onClick={() => handleTogglePublish(mod)}
                    className="p-1.5 text-gray-400 hover:text-green-500 rounded-lg transition-colors"
                    title={mod.isPublished ? "Arsipkan" : "Publikasikan"}
                  >
                    {mod.isPublished ? <ToggleRight className="w-4 h-4" /> : <ToggleLeft className="w-4 h-4" />}
                  </button>
                  <button
                    onClick={() => router.push(`/teacher/modules/${mod.id}/edit`)}
                    className="p-1.5 text-gray-400 hover:text-aws-orange rounded-lg transition-colors"
                    title="Edit"
                  >
                    <FileText className="w-4 h-4" />
                  </button>
                  <button
                    onClick={() => handleDelete(mod.id)}
                    className="p-1.5 text-gray-400 hover:text-red-500 rounded-lg transition-colors"
                    title="Hapus"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
