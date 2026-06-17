"use client";

import { useEffect, useState, useCallback } from "react";
import { useRouter } from "next/navigation";
import { useAuthStore } from "@/stores/authStore";
import { Toast, showToast, type ToastType } from "@/components/shared/Toast";
import { cn } from "@/lib/utils";
import {
  BookOpen, Lock, CheckCircle, Loader2, AlertCircle,
  RefreshCw, Layers, Filter,
} from "lucide-react";

const API_URL = process.env.NEXT_PUBLIC_API_URL || "http://localhost:3000";

interface ModuleItem {
  id: string;
  title: string;
  description?: string | null;
  level: number;
  order: number;
  assignmentCount: number;
  className?: string | null;
  status: "NOT_STARTED" | "IN_PROGRESS" | "COMPLETED";
  progress: number;
  locked: boolean;
  prerequisiteTitle?: string | null;
}

interface ClassOption {
  id: string;
  name: string;
}

export default function StudentModulesPage() {
  const router = useRouter();
  const { user, token, isAuthenticated } = useAuthStore();
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [toast, setToast] = useState<{ message: string; type: ToastType } | null>(null);
  const [modules, setModules] = useState<ModuleItem[]>([]);
  const [classes, setClasses] = useState<ClassOption[]>([]);
  const [selectedClass, setSelectedClass] = useState<string>("");

  useEffect(() => {
    if (!isAuthenticated || !token) {
      router.push("/login");
      return;
    }
    fetchModules();
    fetchClasses();
  }, [isAuthenticated, token, router]);

  const fetchModules = useCallback(async () => {
    if (!token) return;
    setLoading(true);
    setError(null);
    try {
      const url = selectedClass
        ? `${API_URL}/api/student/modules?classId=${selectedClass}`
        : `${API_URL}/api/student/modules`;
      const res = await fetch(url, {
        headers: { Authorization: `Bearer ${token}` },
      });
      if (!res.ok) throw new Error("Gagal memuat modul");
      const json = await res.json();
      setModules(json.data || []);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Terjadi kesalahan");
    } finally {
      setLoading(false);
    }
  }, [token, selectedClass]);

  const fetchClasses = useCallback(async () => {
    if (!token) return;
    try {
      const res = await fetch(`${API_URL}/api/classes/my`, {
        headers: { Authorization: `Bearer ${token}` },
      });
      if (res.ok) {
        const json = await res.json();
        const raw = json.data?.classes ?? json.data ?? json.classes ?? [];
        const list = Array.isArray(raw) ? raw : [];
        setClasses(list);
        if (list.length > 0 && !selectedClass) setSelectedClass(list[0].id);
      }
    } catch {}
  }, [token]);

  const getLevels = (): { level: number; modules: ModuleItem[] }[] => {
    const levelMap = new Map<number, ModuleItem[]>();
    modules.forEach((m) => {
      if (!levelMap.has(m.level)) levelMap.set(m.level, []);
      levelMap.get(m.level)!.push(m);
    });
    return Array.from(levelMap.entries())
      .sort(([a], [b]) => a - b)
      .map(([level, mods]) => ({ level, modules: mods }));
  };

  if (!isAuthenticated || !token) return null;

  return (
    <div className="max-w-5xl mx-auto space-y-8">
      {toast && <Toast message={toast.message} type={toast.type} onClose={() => setToast(null)} />}

      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-gray-900">Modul Belajar</h1>
          <p className="text-gray-500 mt-1">Pelajari materi langkah demi langkah</p>
        </div>
        {classes.length > 0 && (
          <div className="flex items-center gap-2">
            <Filter className="w-4 h-4 text-gray-400" />
            <select value={selectedClass} onChange={(e) => setSelectedClass(e.target.value)}
              className="bg-white border border-gray-200 rounded-xl px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-aws-orange">
              <option value="">Semua Kelas</option>
              {classes.map((c) => (<option key={c.id} value={c.id}>{c.name}</option>))}
            </select>
          </div>
        )}
      </div>

      {loading ? (
        <div className="space-y-6 animate-pulse">
          {[1, 2, 3].map((level) => (
            <div key={level}>
              <div className="h-6 w-48 bg-gray-200 rounded-lg mb-4" />
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div className="h-28 bg-gray-200 rounded-xl" />
                <div className="h-28 bg-gray-200 rounded-xl" />
              </div>
            </div>
          ))}
        </div>
      ) : error ? (
        <div className="flex flex-col items-center justify-center py-16 gap-4">
          <AlertCircle className="w-12 h-12 text-red-400" />
          <p className="text-gray-600">{error}</p>
          <button onClick={fetchModules} className="flex items-center gap-2 px-6 py-3 bg-aws-orange text-white rounded-xl font-medium hover:bg-aws-orange/90">
            <RefreshCw className="w-4 h-4" />Coba Lagi
          </button>
        </div>
      ) : modules.length === 0 ? (
        <div className="bg-white rounded-2xl border border-gray-200 p-12 text-center">
          <BookOpen className="w-16 h-16 text-gray-300 mx-auto mb-4" />
          <h3 className="text-lg font-semibold text-gray-700 mb-2">Belum Ada Modul</h3>
          <p className="text-gray-500">Modul akan muncul setelah gurumu menambahkan materi.</p>
        </div>
      ) : (
        <div className="space-y-8">
          {getLevels().map(({ level, modules: levelMods }) => (
            <div key={level}>
              <div className="flex items-center gap-3 mb-4">
                <div className="p-2 bg-orange-50 rounded-lg">
                  <Layers className="w-5 h-5 text-aws-orange" />
                </div>
                <div>
                  <h2 className="text-lg font-semibold text-gray-900">Level {level}</h2>
                  <p className="text-xs text-gray-400">{levelMods.length} modul</p>
                </div>
              </div>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {levelMods.map((mod) => (
                  <div key={mod.id}
                    className={cn(
                      "relative bg-white rounded-xl border p-5 transition-all",
                      mod.locked ? "border-gray-200 opacity-60" : "border-gray-200 hover:border-aws-orange/30 hover:shadow-md"
                    )}>
                    {mod.locked && (
                      <div className="absolute inset-0 rounded-xl bg-white/60 flex items-center justify-center z-10">
                        <div className="text-center">
                          <Lock className="w-6 h-6 text-gray-400 mx-auto mb-1" />
                          <p className="text-xs text-gray-400">Selesaikan "{mod.prerequisiteTitle}" dulu</p>
                        </div>
                      </div>
                    )}
                    <div className="flex items-start justify-between mb-3">
                      <div className="flex items-center gap-3">
                        <div className={cn("p-2 rounded-lg", mod.status === "COMPLETED" ? "bg-green-50" : "bg-orange-50")}>
                          {mod.status === "COMPLETED" ? (
                            <CheckCircle className="w-5 h-5 text-green-500" />
                          ) : (
                            <BookOpen className="w-5 h-5 text-aws-orange" />
                          )}
                        </div>
                        <div>
                          <h3 className="text-sm font-semibold text-gray-900">{mod.title}</h3>
                          <p className="text-xs text-gray-500 mt-0.5 line-clamp-1">{mod.description}</p>
                        </div>
                      </div>
                      {mod.status === "COMPLETED" && (
                        <span className="px-2 py-0.5 bg-green-50 text-green-600 text-xs font-medium rounded-full">Selesai</span>
                      )}
                    </div>
                    {mod.status !== "COMPLETED" && !mod.locked && (
                      <div className="flex items-center gap-2">
                        <div className="flex-1 h-1.5 bg-gray-100 rounded-full overflow-hidden">
                          <div className="h-full bg-gradient-to-r from-aws-orange to-orange-400 rounded-full transition-all"
                            style={{ width: `${mod.progress}%` }} />
                        </div>
                        <span className="text-xs text-gray-400">{mod.progress}%</span>
                      </div>
                    )}
                    {mod.className && !mod.locked && (
                      <p className="text-xs text-gray-400 mt-2">{mod.className}</p>
                    )}
                  </div>
                ))}
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
