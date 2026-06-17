"use client";

import { useState, useEffect, useCallback } from "react";
import { useRouter } from "next/navigation";
import { useAuthStore } from "@/stores/authStore";
import { Toast, ToastType } from "@/components/shared/Toast";
import { cn } from "@/lib/utils";
import { ArrowLeft, Loader2 } from "lucide-react";

const API_URL = process.env.NEXT_PUBLIC_API_URL || "http://localhost:3000";

interface Props {
  moduleId?: string;
}

export default function ModuleForm({ moduleId }: Props) {
  const router = useRouter();
  const { token } = useAuthStore();
  const [loading, setLoading] = useState(!!moduleId);
  const [saving, setSaving] = useState(false);
  const [toast, setToast] = useState<{ message: string; type: ToastType } | null>(null);
  const [classes, setClasses] = useState<{ id: string; name: string }[]>([]);
  const [allModules, setAllModules] = useState<{ id: string; title: string }[]>([]);

  const [formData, setFormData] = useState({
    title: "",
    description: "",
    content: "",
    level: "1",
    order: "1",
    prerequisiteModuleId: "",
    classId: "",
    isPublished: false,
  });
  const [formErrors, setFormErrors] = useState<Record<string, string>>({});

  const fetchClasses = useCallback(async () => {
    try {
      const res = await fetch(`${API_URL}/api/admin/classes`, {
        headers: { Authorization: `Bearer ${token}` },
      });
      if (res.ok) {
        const json = await res.json();
        setClasses(json.data?.classes ?? []);
      }
    } catch {}
  }, [token]);

  const fetchModule = useCallback(async () => {
    if (!moduleId) return;
    try {
      const res = await fetch(`${API_URL}/api/modules/${moduleId}`, {
        headers: { Authorization: `Bearer ${token}` },
      });
      if (!res.ok) throw new Error("Gagal memuat data modul");
      const json = await res.json();
      const m = json.data;
      setFormData({
        title: m.title,
        description: m.description ?? "",
        content: m.content ?? "",
        level: String(m.level),
        order: String(m.order),
        prerequisiteModuleId: m.prerequisiteModuleId ?? "",
        classId: m.classId ?? "",
        isPublished: m.isPublished,
      });
    } catch (e) {
      setToast({ message: e instanceof Error ? e.message : "Gagal memuat data", type: "error" });
    } finally {
      setLoading(false);
    }
  }, [moduleId, token]);

  useEffect(() => {
    fetchClasses();
    fetch(`${API_URL}/api/modules`, { headers: { Authorization: `Bearer ${token}` } })
      .then((r) => r.ok && r.json())
      .then((json) => setAllModules(json?.data ?? []))
      .catch(() => {});
    if (moduleId) fetchModule();
    else setLoading(false);
  }, [fetchClasses, fetchModule, moduleId, token]);

  const handleSubmit = async () => {
    const errs: Record<string, string> = {};
    if (!formData.title.trim()) errs.title = "Judul wajib diisi";
    if (!formData.description.trim()) errs.description = "Deskripsi wajib diisi";
    if (!formData.content.trim()) errs.content = "Konten wajib diisi";
    if (!formData.classId) errs.classId = "Pilih kelas";
    setFormErrors(errs);
    if (Object.keys(errs).length > 0) return;

    setSaving(true);
    const body = {
      title: formData.title,
      description: formData.description,
      content: formData.content,
      level: parseInt(formData.level),
      order: parseInt(formData.order),
      prerequisiteModuleId: formData.prerequisiteModuleId || null,
      classId: formData.classId,
    };

    try {
      const url = moduleId
        ? `${API_URL}/api/modules/${moduleId}`
        : `${API_URL}/api/modules`;
      const method = moduleId ? "PUT" : "POST";

      const res = await fetch(url, {
        method,
        headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
        body: JSON.stringify(body),
      });
      if (!res.ok) throw new Error(moduleId ? "Gagal mengupdate modul" : "Gagal membuat modul");
      router.push("/teacher/modules");
    } catch (e) {
      setToast({ message: e instanceof Error ? e.message : "Gagal menyimpan", type: "error" });
    } finally {
      setSaving(false);
    }
  };

  if (loading) {
    return (
      <div className="flex items-center justify-center py-20">
        <Loader2 className="w-8 h-8 text-aws-orange animate-spin" />
      </div>
    );
  }

  return (
    <div className="max-w-3xl mx-auto space-y-6">
      {toast && <Toast message={toast.message} type={toast.type} onClose={() => setToast(null)} />}

      <div className="flex items-center gap-3">
        <button onClick={() => router.back()} className="p-2 text-gray-400 hover:text-gray-600 rounded-lg hover:bg-gray-100">
          <ArrowLeft className="w-5 h-5" />
        </button>
        <div>
          <h1 className="text-2xl font-bold text-gray-900">{moduleId ? "Edit Modul" : "Buat Modul Baru"}</h1>
          <p className="text-sm text-gray-500 mt-1">Lengkapi form di bawah untuk {moduleId ? "mengubah" : "membuat"} modul belajar</p>
        </div>
      </div>

      <div className="bg-white rounded-xl border border-gray-200 p-6 space-y-5">
        <div>
          <label className="block text-sm font-medium text-gray-700 mb-1">Judul Modul</label>
          <input
            type="text"
            value={formData.title}
            onChange={(e) => setFormData({ ...formData, title: e.target.value })}
            className={cn("w-full px-3 py-2 border rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-aws-orange", formErrors.title ? "border-red-300" : "border-gray-300")}
            placeholder="Contoh: Pengantar AWS Cloud"
          />
          {formErrors.title && <p className="text-xs text-red-500 mt-1">{formErrors.title}</p>}
        </div>

        <div>
          <label className="block text-sm font-medium text-gray-700 mb-1">Deskripsi</label>
          <textarea
            value={formData.description}
            onChange={(e) => setFormData({ ...formData, description: e.target.value })}
            className={cn("w-full px-3 py-2 border rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-aws-orange", formErrors.description ? "border-red-300" : "border-gray-300")}
            rows={3}
            placeholder="Deskripsi modul"
          />
          {formErrors.description && <p className="text-xs text-red-500 mt-1">{formErrors.description}</p>}
        </div>

        <div className="grid grid-cols-2 gap-4">
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">Level</label>
            <select
              value={formData.level}
              onChange={(e) => setFormData({ ...formData, level: e.target.value })}
              className="w-full px-3 py-2 border border-gray-300 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-aws-orange"
            >
              {[1, 2, 3, 4, 5].map((l) => (
                <option key={l} value={l}>Level {l}</option>
              ))}
            </select>
          </div>
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">Urutan</label>
            <input
              type="number"
              value={formData.order}
              onChange={(e) => setFormData({ ...formData, order: e.target.value })}
              className="w-full px-3 py-2 border border-gray-300 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-aws-orange"
              min={1}
            />
          </div>
        </div>

        <div>
          <label className="block text-sm font-medium text-gray-700 mb-1">Kelas</label>
          <select
            value={formData.classId}
            onChange={(e) => setFormData({ ...formData, classId: e.target.value })}
            className={cn("w-full px-3 py-2 border rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-aws-orange", formErrors.classId ? "border-red-300" : "border-gray-300")}
          >
            <option value="">Pilih kelas</option>
            {classes.map((c) => (
              <option key={c.id} value={c.id}>{c.name}</option>
            ))}
          </select>
          {formErrors.classId && <p className="text-xs text-red-500 mt-1">{formErrors.classId}</p>}
        </div>

        <div>
          <label className="block text-sm font-medium text-gray-700 mb-1">Prasyarat (opsional)</label>
          <select
            value={formData.prerequisiteModuleId}
            onChange={(e) => setFormData({ ...formData, prerequisiteModuleId: e.target.value })}
            className="w-full px-3 py-2 border border-gray-300 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-aws-orange"
          >
            <option value="">Tidak ada prasyarat</option>
            {allModules.filter((m) => m.id !== moduleId).map((m) => (
              <option key={m.id} value={m.id}>{m.title}</option>
            ))}
          </select>
        </div>

        <div>
          <label className="block text-sm font-medium text-gray-700 mb-1">Konten (Markdown)</label>
          <textarea
            value={formData.content}
            onChange={(e) => setFormData({ ...formData, content: e.target.value })}
            className={cn("w-full px-3 py-2 border rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-aws-orange font-mono", formErrors.content ? "border-red-300" : "border-gray-300")}
            rows={12}
            placeholder="Tulis konten modul di sini. Markdown didukung."
          />
          {formErrors.content && <p className="text-xs text-red-500 mt-1">{formErrors.content}</p>}
        </div>
      </div>

      <div className="flex justify-end gap-3">
        <button
          onClick={() => router.back()}
          className="px-4 py-2 text-sm text-gray-700 border border-gray-300 rounded-lg hover:bg-gray-50 transition-colors"
        >
          Batal
        </button>
        <button
          onClick={handleSubmit}
          disabled={saving}
          className="flex items-center gap-2 px-4 py-2 text-sm text-white bg-aws-orange rounded-lg hover:bg-aws-orange/90 transition-colors disabled:opacity-50"
        >
          {saving && <Loader2 className="w-4 h-4 animate-spin" />}
          {moduleId ? "Simpan Perubahan" : "Buat Modul"}
        </button>
      </div>
    </div>
  );
}
