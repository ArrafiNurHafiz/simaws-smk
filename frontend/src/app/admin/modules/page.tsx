"use client";

import { useState, useEffect, useCallback } from "react";
import { useAuthStore } from "@/stores/authStore";
import { Toast, ToastType } from "@/components/shared/Toast";
import { cn } from "@/lib/utils";
import {
  BookOpen, Plus, X, RefreshCw, Eye, Trash2, GripVertical,
  Search, AlertCircle, FileText, ToggleLeft, ToggleRight,
} from "lucide-react";

const API_URL = process.env.NEXT_PUBLIC_API_URL || "http://localhost:3000";

interface Module {
  id: string;
  title: string;
  description: string;
  content?: string;
  level: number;
  order: number;
  isPublished: boolean;
  prerequisiteId: string | null;
  prerequisiteTitle?: string;
  className?: string;
  createdAt: string;
}

export default function AdminModules() {
  const { token } = useAuthStore();
  const [toast, setToast] = useState<{ message: string; type: ToastType } | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [modules, setModules] = useState<Module[]>([]);
  const [search, setSearch] = useState("");
  const [showEditor, setShowEditor] = useState(false);
  const [editingModule, setEditingModule] = useState<Module | null>(null);
  const [showPreview, setShowPreview] = useState(false);
  const [showDeleteConfirm, setShowDeleteConfirm] = useState<string | null>(null);
  const [draggedIndex, setDraggedIndex] = useState<number | null>(null);
  const [formData, setFormData] = useState({
    title: "",
    description: "",
    level: "1",
    order: "1",
    prerequisiteId: "",
    content: "",
    classId: "",
    isPublished: false,
  });
  const [formErrors, setFormErrors] = useState<Record<string, string>>({});

  const fetchModules = useCallback(async () => {
    try {
      setLoading(true);
      setError(null);
      const res = await fetch(`${API_URL}/api/admin/modules`, {
        headers: { Authorization: `Bearer ${token}` },
      });
      if (!res.ok) throw new Error("Gagal memuat data modul");
      const json = await res.json();
      setModules(json.data ?? json.modules ?? []);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Terjadi kesalahan");
    } finally {
      setLoading(false);
    }
  }, [token]);

  useEffect(() => { fetchModules(); }, [fetchModules]);

  const sortedModules = [...modules].sort((a, b) => a.order - b.order);
  const filteredModules = sortedModules.filter((m) => {
    if (!search) return true;
    const q = search.toLowerCase();
    return m.title.toLowerCase().includes(q) || m.description.toLowerCase().includes(q);
  });

  const openEditor = (mod?: Module) => {
    if (mod) {
      setEditingModule(mod);
      setFormData({
        title: mod.title,
        description: mod.description,
        level: String(mod.level),
        order: String(mod.order),
        prerequisiteId: mod.prerequisiteId ?? "",
        content: "",
        classId: "",
        isPublished: mod.isPublished,
      });
    } else {
      setEditingModule(null);
      setFormData({
        title: "", description: "", level: "1", order: String(modules.length + 1),
        prerequisiteId: "", content: "", classId: "", isPublished: false,
      });
    }
    setFormErrors({});
    setShowEditor(true);
  };

  const validateForm = () => {
    const errs: Record<string, string> = {};
    if (!formData.title.trim()) errs.title = "Judul modul wajib diisi";
    if (!formData.description.trim()) errs.description = "Deskripsi wajib diisi";
    setFormErrors(errs);
    return Object.keys(errs).length === 0;
  };

  const handleSave = async () => {
    if (!validateForm()) return;
    const body = {
      ...formData,
      level: parseInt(formData.level),
      order: parseInt(formData.order),
      prerequisiteId: formData.prerequisiteId || null,
      classId: formData.classId || null,
    };

    try {
      const url = editingModule
        ? `${API_URL}/api/admin/modules/${editingModule.id}`
        : `${API_URL}/api/admin/modules`;
      const method = editingModule ? "PUT" : "POST";

      const res = await fetch(url, {
        method,
        headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
        body: JSON.stringify(body),
      });
      if (!res.ok) throw new Error(editingModule ? "Gagal mengupdate modul" : "Gagal membuat modul");
      const json = await res.json();

      if (editingModule) {
        setModules((prev) => prev.map((m) => (m.id === editingModule.id ? (json.data ?? json.module ?? { ...editingModule, ...body }) : m)));
      } else {
        const newMod = json.data ?? json.module ?? { ...body, id: String(Date.now()), createdAt: new Date().toISOString(), isPublished: false };
        setModules((prev) => [...prev, newMod]);
      }
      setShowEditor(false);
      setEditingModule(null);
      setToast({ message: editingModule ? "Modul berhasil diupdate" : "Modul berhasil dibuat", type: "success" });
    } catch (e) {
      setToast({ message: e instanceof Error ? e.message : "Gagal menyimpan modul", type: "error" });
    }
  };

  const handleDelete = async (id: string) => {
    try {
      const res = await fetch(`${API_URL}/api/admin/modules/${id}`, {
        method: "DELETE",
        headers: { Authorization: `Bearer ${token}` },
      });
      if (!res.ok) throw new Error("Gagal menghapus modul");
      setModules((prev) => prev.filter((m) => m.id !== id));
      setShowDeleteConfirm(null);
      setToast({ message: "Modul berhasil dihapus", type: "success" });
    } catch (e) {
      setToast({ message: e instanceof Error ? e.message : "Gagal menghapus modul", type: "error" });
    }
  };

  const handleTogglePublish = async (mod: Module) => {
    const newPublished = !mod.isPublished;
    try {
      const res = await fetch(`${API_URL}/api/admin/modules/${mod.id}`, {
        method: "PUT",
        headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
        body: JSON.stringify({ isPublished: newPublished }),
      });
      if (!res.ok) throw new Error("Gagal mengubah status publish");
      setModules((prev) => prev.map((m) => (m.id === mod.id ? { ...m, isPublished: newPublished } : m)));
      setToast({ message: `Modul ${newPublished ? "dipublikasikan" : "diarsipkan"}`, type: "success" });
    } catch (e) {
      setToast({ message: e instanceof Error ? e.message : "Gagal mengubah status", type: "error" });
    }
  };

  const handleDragStart = (index: number) => setDraggedIndex(index);
  const handleDragOver = (e: React.DragEvent, index: number) => {
    e.preventDefault();
    if (draggedIndex === null || draggedIndex === index) return;
    const items = [...filteredModules];
    const [dragged] = items.splice(draggedIndex, 1);
    items.splice(index, 0, dragged);
    const reordered = items.map((m, i) => ({ ...m, order: i + 1 }));
    setModules(reordered);
    setDraggedIndex(index);
  };
  const handleDragEnd = () => {
    if (draggedIndex === null) return;
    const items = [...modules];
    const reordered = items.map((m, i) => ({ ...m, order: i + 1 }));
    setModules(reordered);
    setDraggedIndex(null);
  };

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setShowEditor(false);
        setShowPreview(false);
        setShowDeleteConfirm(null);
      }
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, []);

  return (
    <div className="space-y-6">
      {toast && <Toast message={toast.message} type={toast.type} onClose={() => setToast(null)} />}

      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-gray-900">Modul</h1>
          <p className="text-sm text-gray-500 mt-1">Kelola modul pembelajaran SIMAWS-SMK</p>
        </div>
        <div className="flex items-center gap-2">
          <button
            onClick={() => openEditor()}
            className="flex items-center gap-2 px-4 py-2 bg-aws-orange text-white rounded-lg hover:bg-aws-orange-dark transition-colors text-sm"
            aria-label="Buat modul"
          >
            <Plus className="w-4 h-4" />
            Buat Modul
          </button>
        </div>
      </div>

      <div className="relative w-full sm:w-64">
        <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-gray-400" />
        <input
          type="text"
          placeholder="Cari modul..."
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          className="w-full pl-9 pr-4 py-2 bg-white border border-gray-300 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-aws-orange focus:border-transparent"
          aria-label="Cari modul"
        />
      </div>

      {loading ? (
        <div className="space-y-2">
          {[...Array(5)].map((_, i) => (
            <div key={i} className="bg-white rounded-xl border border-gray-200 p-4 flex items-center gap-4">
              <div className="w-6 h-6 bg-gray-200 rounded animate-pulse" />
              <div className="flex-1 space-y-2">
                <div className="h-4 w-48 bg-gray-200 rounded animate-pulse" />
                <div className="h-3 w-64 bg-gray-100 rounded animate-pulse" />
              </div>
              <div className="h-6 w-16 bg-gray-200 rounded animate-pulse" />
            </div>
          ))}
        </div>
      ) : error ? (
        <div className="flex flex-col items-center justify-center py-16 bg-white rounded-xl border border-gray-200">
          <AlertCircle className="w-12 h-12 text-red-400 mb-3" />
          <p className="text-gray-500 mb-4">{error}</p>
          <button onClick={fetchModules} className="flex items-center gap-2 px-4 py-2 bg-aws-orange text-white rounded-lg hover:bg-aws-orange-dark transition-colors text-sm">
            <RefreshCw className="w-4 h-4" />
            Muat Ulang
          </button>
        </div>
      ) : filteredModules.length === 0 ? (
        <div className="flex flex-col items-center justify-center py-16 bg-white rounded-xl border border-gray-200">
          <BookOpen className="w-12 h-12 text-gray-300 mb-3" />
          <p className="text-gray-500 font-medium">Belum ada modul</p>
          <p className="text-sm text-gray-400 mt-1">
            {search ? "Tidak ada hasil untuk pencarian ini" : "Klik Buat Modul untuk membuat modul baru"}
          </p>
        </div>
      ) : (
        <div className="space-y-2">
          {filteredModules.map((mod, index) => (
            <div
              key={mod.id}
              draggable
              onDragStart={() => handleDragStart(index)}
              onDragOver={(e) => handleDragOver(e, index)}
              onDragEnd={handleDragEnd}
              className={cn(
                "bg-white rounded-xl border border-gray-200 p-4 flex items-center gap-4 transition-all hover:shadow-sm",
                draggedIndex === index && "opacity-50 border-aws-orange",
              )}
            >
              <div className="cursor-grab text-gray-300 hover:text-gray-500" aria-label="Seret untuk urutkan">
                <GripVertical className="w-5 h-5" />
              </div>
              <div className="flex-1 min-w-0">
                <div className="flex items-center gap-2">
                  <h3 className="font-medium text-gray-900">{mod.title}</h3>
                  <span className="text-xs text-gray-400">Level {mod.level}</span>
                  {mod.prerequisiteTitle && (
                    <span className="text-xs text-gray-400">
                      (prasyarat: {mod.prerequisiteTitle})
                    </span>
                  )}
                  {mod.className && (
                    <span className="text-xs text-aws-blue bg-blue-50 px-1.5 py-0.5 rounded">
                      {mod.className}
                    </span>
                  )}
                </div>
                <p className="text-sm text-gray-500 truncate mt-0.5">{mod.description}</p>
              </div>
              <div className="flex items-center gap-2 flex-shrink-0">
                <span className={cn(
                  "inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-xs font-medium",
                  mod.isPublished
                    ? "bg-green-50 text-aws-green"
                    : "bg-gray-100 text-gray-500"
                )}>
                  {mod.isPublished ? "Published" : "Draft"}
                </span>
                <button
                  onClick={() => handleTogglePublish(mod)}
                  className="p-1.5 text-gray-400 hover:text-aws-green rounded-lg transition-colors"
                  aria-label={mod.isPublished ? "Arsipkan" : "Publikasikan"}
                >
                  {mod.isPublished ? <ToggleRight className="w-4 h-4" /> : <ToggleLeft className="w-4 h-4" />}
                </button>
                <button
                  onClick={() => { setShowPreview(true); setEditingModule(mod); }}
                  className="p-1.5 text-gray-400 hover:text-aws-blue rounded-lg transition-colors"
                  aria-label="Preview modul"
                >
                  <Eye className="w-4 h-4" />
                </button>
                <button
                  onClick={() => openEditor(mod)}
                  className="p-1.5 text-gray-400 hover:text-aws-orange rounded-lg transition-colors"
                  aria-label="Edit modul"
                >
                  <FileText className="w-4 h-4" />
                </button>
                <button
                  onClick={() => setShowDeleteConfirm(mod.id)}
                  className="p-1.5 text-gray-400 hover:text-aws-red rounded-lg transition-colors"
                  aria-label="Hapus modul"
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              </div>
            </div>
          ))}
        </div>
      )}

      {showEditor && (
        <div className="fixed inset-0 z-50 flex items-start justify-center pt-10 pb-10 overflow-y-auto" role="dialog" aria-modal="true" aria-label="Editor modul">
          <div className="fixed inset-0 bg-black/40" onClick={() => setShowEditor(false)} />
          <div className="relative bg-white rounded-xl shadow-xl border border-gray-200 p-6 w-full max-w-2xl mx-4">
            <div className="flex items-center justify-between mb-5">
              <h2 className="text-lg font-semibold text-gray-900">
                {editingModule ? "Edit Modul" : "Buat Modul Baru"}
              </h2>
              <button onClick={() => setShowEditor(false)} className="p-1 text-gray-400 hover:text-gray-600" aria-label="Tutup">
                <X className="w-5 h-5" />
              </button>
            </div>
            <div className="space-y-4 max-h-[60vh] overflow-y-auto pr-2">
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">Judul Modul</label>
                <input
                  type="text"
                  value={formData.title}
                  onChange={(e) => setFormData({ ...formData, title: e.target.value })}
                  className={cn("w-full px-3 py-2 border rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-aws-orange", formErrors.title ? "border-red-300" : "border-gray-300")}
                  placeholder="Contoh: Pengantar AWS Cloud"
                  aria-label="Judul modul"
                />
                {formErrors.title && <p className="text-xs text-aws-red mt-1">{formErrors.title}</p>}
              </div>
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">Deskripsi</label>
                <textarea
                  value={formData.description}
                  onChange={(e) => setFormData({ ...formData, description: e.target.value })}
                  className={cn("w-full px-3 py-2 border rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-aws-orange", formErrors.description ? "border-red-300" : "border-gray-300")}
                  rows={3}
                  placeholder="Deskripsi modul"
                  aria-label="Deskripsi"
                />
                {formErrors.description && <p className="text-xs text-aws-red mt-1">{formErrors.description}</p>}
              </div>
              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1">Level</label>
                  <select
                    value={formData.level}
                    onChange={(e) => setFormData({ ...formData, level: e.target.value })}
                    className="w-full px-3 py-2 border border-gray-300 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-aws-orange"
                    aria-label="Level"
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
                    aria-label="Urutan"
                  />
                </div>
              </div>
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">Prasyarat (opsional)</label>
                <select
                  value={formData.prerequisiteId}
                  onChange={(e) => setFormData({ ...formData, prerequisiteId: e.target.value })}
                  className="w-full px-3 py-2 border border-gray-300 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-aws-orange"
                  aria-label="Prasyarat"
                >
                  <option value="">Tidak ada prasyarat</option>
                  {modules.filter((m) => m.id !== editingModule?.id).map((m) => (
                    <option key={m.id} value={m.id}>{m.title}</option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">Konten</label>
                <textarea
                  value={formData.content}
                  onChange={(e) => setFormData({ ...formData, content: e.target.value })}
                  className="w-full px-3 py-2 border border-gray-300 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-aws-orange font-mono"
                  rows={10}
                  placeholder="Tulis konten modul di sini. Markdown didukung."
                  aria-label="Konten"
                />
              </div>
              <div className="flex items-center gap-2">
                <input
                  type="checkbox"
                  id="publish-check"
                  checked={formData.isPublished}
                  onChange={(e) => setFormData({ ...formData, isPublished: e.target.checked })}
                  className="w-4 h-4 rounded border-gray-300 text-aws-orange focus:ring-aws-orange"
                />
                <label htmlFor="publish-check" className="text-sm text-gray-700">Publikasikan</label>
              </div>
            </div>
            <div className="flex justify-end gap-3 mt-6 pt-4 border-t border-gray-100">
              <button onClick={() => setShowEditor(false)} className="px-4 py-2 text-sm text-gray-700 border border-gray-300 rounded-lg hover:bg-gray-50 transition-colors">
                Batal
              </button>
              <button onClick={handleSave} className="px-4 py-2 text-sm text-white bg-aws-orange rounded-lg hover:bg-aws-orange-dark transition-colors">
                {editingModule ? "Update" : "Simpan"}
              </button>
            </div>
          </div>
        </div>
      )}

      {showPreview && editingModule && (
        <div className="fixed inset-0 z-50 flex items-center justify-center" role="dialog" aria-modal="true" aria-label="Preview modul">
          <div className="fixed inset-0 bg-black/40" onClick={() => setShowPreview(false)} />
          <div className="relative bg-white rounded-xl shadow-xl border border-gray-200 p-6 w-full max-w-2xl mx-4 max-h-[80vh] overflow-y-auto">
            <div className="flex items-center justify-between mb-5">
              <h2 className="text-lg font-semibold text-gray-900">Preview: {editingModule.title}</h2>
              <button onClick={() => setShowPreview(false)} className="p-1 text-gray-400 hover:text-gray-600" aria-label="Tutup">
                <X className="w-5 h-5" />
              </button>
            </div>
            <div className="prose prose-sm max-w-none">
              <div className="flex items-center gap-2 mb-4">
                <span className="px-2.5 py-0.5 bg-aws-orange/10 text-aws-orange rounded-full text-xs font-medium">
                  Level {editingModule.level}
                </span>
                <span className={cn(
                  "px-2.5 py-0.5 rounded-full text-xs font-medium",
                  editingModule.isPublished ? "bg-green-50 text-aws-green" : "bg-gray-100 text-gray-500"
                )}>
                  {editingModule.isPublished ? "Published" : "Draft"}
                </span>
              </div>
              <p className="text-gray-600">{editingModule.description}</p>
              <hr className="my-4" />
              <div className="text-gray-500 text-sm whitespace-pre-wrap font-mono bg-gray-50 rounded-lg p-4">
                {editingModule.content || "Tidak ada konten"}
              </div>
            </div>
          </div>
        </div>
      )}

      {showDeleteConfirm && (
        <div className="fixed inset-0 z-50 flex items-center justify-center" role="dialog" aria-modal="true" aria-label="Konfirmasi hapus">
          <div className="fixed inset-0 bg-black/40" onClick={() => setShowDeleteConfirm(null)} />
          <div className="relative bg-white rounded-xl shadow-xl border border-gray-200 p-6 w-full max-w-sm mx-4">
            <div className="flex flex-col items-center text-center">
              <div className="w-12 h-12 bg-red-100 rounded-full flex items-center justify-center mb-3">
                <Trash2 className="w-6 h-6 text-aws-red" />
              </div>
              <h2 className="text-lg font-semibold text-gray-900">Hapus Modul?</h2>
              <p className="text-sm text-gray-500 mt-1">Tindakan ini tidak bisa dibatalkan.</p>
            </div>
            <div className="flex justify-end gap-3 mt-6">
              <button onClick={() => setShowDeleteConfirm(null)} className="px-4 py-2 text-sm text-gray-700 border border-gray-300 rounded-lg hover:bg-gray-50 transition-colors">
                Batal
              </button>
              <button onClick={() => handleDelete(showDeleteConfirm)} className="px-4 py-2 text-sm text-white bg-aws-red rounded-lg hover:bg-red-700 transition-colors">
                Hapus
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
