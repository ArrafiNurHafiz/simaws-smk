"use client";

import { useState, useEffect, useCallback } from "react";
import { useAuthStore } from "@/stores/authStore";
import { Toast, ToastType } from "@/components/shared/Toast";
import { cn } from "@/lib/utils";
import {
  School, Plus, X, RefreshCw, Users, BookOpen, ClipboardList,
  ChevronDown, ChevronUp, Copy, Check, Archive, AlertCircle,
  Search, Trash2, UserMinus,
} from "lucide-react";

const API_URL = process.env.NEXT_PUBLIC_API_URL || "http://localhost:3000";

interface ClassData {
  id: string;
  name: string;
  code: string;
  description: string;
  teacherId: string;
  teacherName: string;
  studentCount: number;
  status: "ACTIVE" | "ARCHIVED";
}

interface Teacher {
  id: string;
  name: string;
  email: string;
}

interface Student {
  id: string;
  name: string;
  email: string;
}

export default function AdminClasses() {
  const { token } = useAuthStore();

  const normalizeClass = (c: any): ClassData => ({
    id: c.id,
    name: c.name,
    code: c.code ?? "",
    description: c.description ?? "",
    teacherId: c.teacherId ?? "",
    teacherName: typeof c.teacher === "string" ? c.teacher : c.teacher?.name ?? c.teacherName ?? "-",
    studentCount: c.studentCount ?? c._count?.members ?? 0,
    status: c.isActive === false ? "ARCHIVED" : c.status ?? "ACTIVE",
  });

  const [toast, setToast] = useState<{ message: string; type: ToastType } | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [classes, setClasses] = useState<ClassData[]>([]);
  const [teachers, setTeachers] = useState<Teacher[]>([]);
  const [expandedId, setExpandedId] = useState<string | null>(null);
  const [expandedTab, setExpandedTab] = useState<"members" | "modules" | "assignments">("members");
  const [showCreateModal, setShowCreateModal] = useState(false);
  const [search, setSearch] = useState("");
  const [copied, setCopied] = useState<string | null>(null);
  const [classStudents, setClassStudents] = useState<Record<string, Student[]>>({});
  const [formData, setFormData] = useState({ name: "", description: "", teacherId: "" });
  const [formErrors, setFormErrors] = useState<Record<string, string>>({});

  const fetchClasses = useCallback(async () => {
    try {
      setLoading(true);
      setError(null);
      const res = await fetch(`${API_URL}/api/admin/classes`, {
        headers: { Authorization: `Bearer ${token}` },
      });
      if (!res.ok) throw new Error("Gagal memuat data kelas");
      const json = await res.json();
      const raw = json.data?.classes ?? json.data ?? json.classes ?? [];
      setClasses((Array.isArray(raw) ? raw : []).map(normalizeClass));
    } catch (e) {
      setError(e instanceof Error ? e.message : "Terjadi kesalahan");
    } finally {
      setLoading(false);
    }
  }, [token]);

  const fetchTeachers = useCallback(async () => {
    try {
      const res = await fetch(`${API_URL}/api/admin/classes/teachers`, {
        headers: { Authorization: `Bearer ${token}` },
      });
      if (res.ok) {
        const json = await res.json();
        setTeachers(json.data?.teachers ?? json.data ?? json.teachers ?? []);
        return;
      }
    } catch {}
  }, [token]);

  const fetchClassStudents = useCallback(async (classId: string) => {
    if (classStudents[classId]) return;
    try {
      const res = await fetch(`${API_URL}/api/admin/classes/${classId}/students`, {
        headers: { Authorization: `Bearer ${token}` },
      });
      if (res.ok) {
        const json = await res.json();
        const raw = json.data ?? json.students ?? [];
        const normalized = (Array.isArray(raw) ? raw : []).map((s: any) => ({
          id: s.user?.id ?? s.id,
          name: s.user?.name ?? s.name ?? "-",
          email: s.user?.email ?? s.email ?? "",
        }));
        setClassStudents((prev) => ({ ...prev, [classId]: normalized }));
        return;
      }
    } catch {}
  }, [token, classStudents]);

  useEffect(() => { fetchClasses(); fetchTeachers(); }, [fetchClasses, fetchTeachers]);

  const filteredClasses = classes.filter((c) => {
    if (!search) return true;
    const q = search.toLowerCase();
    return c.name.toLowerCase().includes(q) || c.code.toLowerCase().includes(q) || c.teacherName.toLowerCase().includes(q);
  });

  const handleCopyCode = async (code: string) => {
    await navigator.clipboard.writeText(code);
    setCopied(code);
    setTimeout(() => setCopied(null), 2000);
    setToast({ message: "Kode kelas disalin", type: "success" });
  };

  const handleCreate = async () => {
    const errs: Record<string, string> = {};
    if (!formData.name.trim()) errs.name = "Nama kelas wajib diisi";
    if (!formData.teacherId) errs.teacherId = "Pilih guru";
    setFormErrors(errs);
    if (Object.keys(errs).length > 0) return;

    try {
      const res = await fetch(`${API_URL}/api/admin/classes`, {
        method: "POST",
        headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
        body: JSON.stringify(formData),
      });
      if (!res.ok) throw new Error("Gagal membuat kelas");
      const json = await res.json();
      setClasses((prev) => [...prev, normalizeClass(json.data ?? json.class)]);
      setShowCreateModal(false);
      setFormData({ name: "", description: "", teacherId: "" });
      setToast({ message: "Kelas berhasil dibuat", type: "success" });
    } catch (e) {
      setToast({ message: e instanceof Error ? e.message : "Gagal membuat kelas", type: "error" });
    }
  };

  const handleToggleStatus = async (cls: ClassData) => {
    const newIsActive = cls.status !== "ACTIVE";
    try {
      const res = await fetch(`${API_URL}/api/admin/classes/${cls.id}`, {
        method: "PUT",
        headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
        body: JSON.stringify({ isActive: newIsActive }),
      });
      if (!res.ok) throw new Error("Gagal mengubah status");
      setClasses((prev) => prev.map((c) => (c.id === cls.id ? { ...c, status: newIsActive ? "ACTIVE" : "ARCHIVED" } : c)));
      setToast({ message: `Kelas ${newIsActive ? "diaktifkan" : "diarsipkan"}`, type: "success" });
    } catch (e) {
      setToast({ message: e instanceof Error ? e.message : "Gagal mengubah status", type: "error" });
    }
  };

  const handleRemoveStudent = async (classId: string, studentId: string) => {
    try {
      const res = await fetch(`${API_URL}/api/admin/classes/${classId}/students/${studentId}`, {
        method: "DELETE",
        headers: { Authorization: `Bearer ${token}` },
      });
      if (!res.ok) throw new Error("Gagal menghapus siswa");
      setClassStudents((prev) => ({
        ...prev,
        [classId]: (prev[classId] ?? []).filter((s) => s.id !== studentId),
      }));
      setClasses((prev) => prev.map((c) => (c.id === classId ? { ...c, studentCount: Math.max(0, c.studentCount - 1) } : c)));
      setToast({ message: "Siswa berhasil dikeluarkan", type: "success" });
    } catch (e) {
      setToast({ message: e instanceof Error ? e.message : "Gagal menghapus siswa", type: "error" });
    }
  };

  const toggleExpand = (id: string) => {
    if (expandedId === id) {
      setExpandedId(null);
    } else {
      setExpandedId(id);
      fetchClassStudents(id);
    }
  };

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setShowCreateModal(false);
        setExpandedId(null);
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
          <h1 className="text-2xl font-bold text-gray-900">Kelas</h1>
          <p className="text-sm text-gray-500 mt-1">Kelola kelas pembelajaran SIMAWS-SMK</p>
        </div>
        <div className="flex items-center gap-2">
          <button
            onClick={() => { setFormData({ name: "", description: "", teacherId: "" }); setFormErrors({}); setShowCreateModal(true); }}
            className="flex items-center gap-2 px-4 py-2 bg-aws-orange text-white rounded-lg hover:bg-aws-orange-dark transition-colors text-sm"
            aria-label="Buat kelas"
          >
            <Plus className="w-4 h-4" />
            Buat Kelas
          </button>
        </div>
      </div>

      <div className="relative w-full sm:w-64">
        <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-gray-400" />
        <input
          type="text"
          placeholder="Cari kelas..."
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          className="w-full pl-9 pr-4 py-2 bg-white border border-gray-300 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-aws-orange focus:border-transparent"
          aria-label="Cari kelas"
        />
      </div>

      {loading ? (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {[...Array(6)].map((_, i) => (
            <div key={i} className="bg-white rounded-xl border border-gray-200 p-5">
              <div className="h-5 w-32 bg-gray-200 rounded animate-pulse mb-3" />
              <div className="h-4 w-24 bg-gray-100 rounded animate-pulse mb-2" />
              <div className="h-3 w-40 bg-gray-100 rounded animate-pulse mb-4" />
              <div className="flex gap-2">
                <div className="h-6 w-16 bg-gray-200 rounded animate-pulse" />
                <div className="h-6 w-16 bg-gray-200 rounded animate-pulse" />
              </div>
            </div>
          ))}
        </div>
      ) : error ? (
        <div className="flex flex-col items-center justify-center py-16 bg-white rounded-xl border border-gray-200">
          <AlertCircle className="w-12 h-12 text-red-400 mb-3" />
          <p className="text-gray-500 mb-4">{error}</p>
          <button onClick={fetchClasses} className="flex items-center gap-2 px-4 py-2 bg-aws-orange text-white rounded-lg hover:bg-aws-orange-dark transition-colors text-sm">
            <RefreshCw className="w-4 h-4" />
            Muat Ulang
          </button>
        </div>
      ) : filteredClasses.length === 0 ? (
        <div className="flex flex-col items-center justify-center py-16 bg-white rounded-xl border border-gray-200">
          <School className="w-12 h-12 text-gray-300 mb-3" />
          <p className="text-gray-500 font-medium">Belum ada kelas</p>
          <p className="text-sm text-gray-400 mt-1">
            {search ? "Tidak ada hasil untuk pencarian ini" : "Klik Buat Kelas untuk membuat kelas baru"}
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {filteredClasses.map((cls) => (
            <div key={cls.id} className="bg-white rounded-xl border border-gray-200 shadow-sm hover:shadow-md transition-shadow">
              <div className="p-5">
                <div className="flex items-start justify-between mb-3">
                  <div className="flex items-center gap-3">
                    <div className="w-10 h-10 bg-aws-orange/10 rounded-lg flex items-center justify-center">
                      <School className="w-5 h-5 text-aws-orange" />
                    </div>
                    <div>
                      <h3 className="font-semibold text-gray-900">{cls.name}</h3>
                      <p className="text-xs text-gray-400">{cls.code}</p>
                    </div>
                  </div>
                  <span className={cn(
                    "px-2 py-0.5 rounded-full text-xs font-medium",
                    cls.status === "ACTIVE" ? "bg-green-50 text-aws-green" : "bg-gray-100 text-gray-500"
                  )}>
                    {cls.status === "ACTIVE" ? "Aktif" : "Arsip"}
                  </span>
                </div>
                <p className="text-sm text-gray-500 mb-3 line-clamp-2">{cls.description || "Tidak ada deskripsi"}</p>
                <div className="flex items-center gap-4 text-sm text-gray-500 mb-4">
                  <span className="flex items-center gap-1">
                    <Users className="w-4 h-4" />
                    {cls.studentCount} siswa
                  </span>
                  <span>{cls.teacherName}</span>
                </div>
                <div className="flex items-center gap-2 flex-wrap">
                  <button
                    onClick={() => handleCopyCode(cls.code)}
                    className="flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium border border-gray-300 rounded-lg hover:bg-gray-50 transition-colors"
                    aria-label={`Salin kode kelas ${cls.code}`}
                  >
                    {copied === cls.code ? <Check className="w-3.5 h-3.5 text-aws-green" /> : <Copy className="w-3.5 h-3.5" />}
                    {copied === cls.code ? "Tersalin" : "Salin Kode"}
                  </button>
                  <button
                    onClick={() => handleToggleStatus(cls)}
                    className={cn(
                      "flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg transition-colors",
                      cls.status === "ACTIVE"
                        ? "text-gray-500 border border-gray-300 hover:bg-gray-50"
                        : "text-aws-green border border-aws-green/30 hover:bg-green-50"
                    )}
                    aria-label={cls.status === "ACTIVE" ? "Arsipkan kelas" : "Aktifkan kelas"}
                  >
                    <Archive className="w-3.5 h-3.5" />
                    {cls.status === "ACTIVE" ? "Arsipkan" : "Aktifkan"}
                  </button>
                  <button
                    onClick={() => toggleExpand(cls.id)}
                    className="flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-aws-blue border border-aws-blue/30 rounded-lg hover:bg-blue-50 transition-colors ml-auto"
                    aria-label={expandedId === cls.id ? "Tutup detail" : "Lihat detail"}
                  >
                    {expandedId === cls.id ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
                    Detail
                  </button>
                </div>
              </div>

              {expandedId === cls.id && (
                <div className="border-t border-gray-100">
                  <div className="flex border-b border-gray-100">
                    {(["members", "modules", "assignments"] as const).map((tab) => (
                      <button
                        key={tab}
                        onClick={() => setExpandedTab(tab)}
                        className={cn(
                          "flex-1 px-3 py-2.5 text-xs font-medium transition-colors border-b-2",
                          expandedTab === tab
                            ? "text-aws-orange border-aws-orange"
                            : "text-gray-500 border-transparent hover:text-gray-700"
                        )}
                        aria-pressed={expandedTab === tab}
                      >
                        {tab === "members" ? "Anggota" : tab === "modules" ? "Modul" : "Tugas"}
                      </button>
                    ))}
                  </div>
                  <div className="p-4">
                    {expandedTab === "members" && (
                      <div>
                        {(classStudents[cls.id] ?? []).length > 0 ? (
                          <div className="space-y-2 max-h-48 overflow-y-auto">
                            {(classStudents[cls.id] ?? []).map((s) => (
                              <div key={s.id} className="flex items-center justify-between py-1.5">
                                <div className="flex items-center gap-2">
                                  <div className="w-7 h-7 bg-gray-100 rounded-full flex items-center justify-center text-xs font-medium text-gray-600">
                                    {s.name?.charAt(0) ?? "?"}
                                  </div>
                                  <div>
                                    <p className="text-sm text-gray-900">{s.name}</p>
                                    <p className="text-xs text-gray-400">{s.email}</p>
                                  </div>
                                </div>
                                <button
                                  onClick={() => handleRemoveStudent(cls.id, s.id)}
                                  className="p-1.5 text-gray-400 hover:text-aws-red hover:bg-red-50 rounded-lg transition-colors"
                                  aria-label={`Keluarkan ${s.name}`}
                                >
                                  <UserMinus className="w-3.5 h-3.5" />
                                </button>
                              </div>
                            ))}
                          </div>
                        ) : (
                          <p className="text-sm text-gray-400 text-center py-4">Belum ada anggota</p>
                        )}
                      </div>
                    )}
                    {expandedTab === "modules" && token && <ClassModules classId={cls.id} token={token} />}
                    {expandedTab === "assignments" && token && <ClassAssignments classId={cls.id} token={token} />}
                  </div>
                </div>
              )}
            </div>
          ))}
        </div>
      )}

      {showCreateModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center" role="dialog" aria-modal="true" aria-label="Buat kelas">
          <div className="fixed inset-0 bg-black/40" onClick={() => setShowCreateModal(false)} />
          <div className="relative bg-white rounded-xl shadow-xl border border-gray-200 p-6 w-full max-w-md mx-4">
            <div className="flex items-center justify-between mb-5">
              <h2 className="text-lg font-semibold text-gray-900">Buat Kelas Baru</h2>
              <button onClick={() => setShowCreateModal(false)} className="p-1 text-gray-400 hover:text-gray-600" aria-label="Tutup">
                <X className="w-5 h-5" />
              </button>
            </div>
            <div className="space-y-4">
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">Nama Kelas</label>
                <input
                  type="text"
                  value={formData.name}
                  onChange={(e) => setFormData({ ...formData, name: e.target.value })}
                  className={cn("w-full px-3 py-2 border rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-aws-orange", formErrors.name ? "border-red-300" : "border-gray-300")}
                  placeholder="Contoh: X RPL 1"
                  aria-label="Nama kelas"
                />
                {formErrors.name && <p className="text-xs text-aws-red mt-1">{formErrors.name}</p>}
              </div>
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">Deskripsi</label>
                <textarea
                  value={formData.description}
                  onChange={(e) => setFormData({ ...formData, description: e.target.value })}
                  className="w-full px-3 py-2 border border-gray-300 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-aws-orange"
                  rows={3}
                  placeholder="Deskripsi kelas (opsional)"
                  aria-label="Deskripsi"
                />
              </div>
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">Guru</label>
                <select
                  value={formData.teacherId}
                  onChange={(e) => setFormData({ ...formData, teacherId: e.target.value })}
                  className={cn("w-full px-3 py-2 border rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-aws-orange", formErrors.teacherId ? "border-red-300" : "border-gray-300")}
                  aria-label="Pilih guru"
                >
                  <option value="">Pilih guru...</option>
                  {teachers.map((t) => (
                    <option key={t.id} value={t.id}>{t.name}</option>
                  ))}
                </select>
                {formErrors.teacherId && <p className="text-xs text-aws-red mt-1">{formErrors.teacherId}</p>}
              </div>
            </div>
            <div className="flex justify-end gap-3 mt-6">
              <button onClick={() => setShowCreateModal(false)} className="px-4 py-2 text-sm text-gray-700 border border-gray-300 rounded-lg hover:bg-gray-50 transition-colors">
                Batal
              </button>
              <button onClick={handleCreate} className="px-4 py-2 text-sm text-white bg-aws-orange rounded-lg hover:bg-aws-orange-dark transition-colors">
                Simpan
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

const API = process.env.NEXT_PUBLIC_API_URL || "http://localhost:3000";

function ClassModules({ classId, token }: { classId: string; token: string }) {
  const [modules, setModules] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    fetch(`${API}/api/admin/classes/${classId}/modules`, {
      headers: { Authorization: `Bearer ${token}` },
    })
      .then((r) => r.json())
      .then((j) => {
        const raw = j.data?.modules ?? j.data ?? j.modules ?? [];
        setModules(Array.isArray(raw) ? raw : []);
      })
      .catch(() => setModules([]))
      .finally(() => setLoading(false));
  }, [classId, token]);

  if (loading) {
    return <div className="flex justify-center py-4"><div className="w-5 h-5 border-2 border-aws-orange border-t-transparent rounded-full animate-spin" /></div>;
  }
  if (modules.length === 0) {
    return <p className="text-sm text-gray-400 text-center py-4"><BookOpen className="w-4 h-4 inline mr-1" />Belum ada modul</p>;
  }
  return (
    <div className="space-y-2 max-h-48 overflow-y-auto">
      {modules.map((m: any) => (
        <div key={m.id} className="flex items-center justify-between py-1.5">
          <div>
            <p className="text-sm text-gray-900">{m.title}</p>
            <p className="text-xs text-gray-400">Level {m.level}</p>
          </div>
          <span className={cn("px-2 py-0.5 rounded text-xs font-medium", m.isPublished ? "bg-green-50 text-aws-green" : "bg-gray-100 text-gray-500")}>
            {m.isPublished ? "Terbit" : "Draft"}
          </span>
        </div>
      ))}
    </div>
  );
}

function ClassAssignments({ classId, token }: { classId: string; token: string }) {
  const [assignments, setAssignments] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    fetch(`${API}/api/admin/classes/${classId}/assignments`, {
      headers: { Authorization: `Bearer ${token}` },
    })
      .then((r) => r.json())
      .then((j) => {
        const raw = j.data?.assignments ?? j.data ?? j.assignments ?? [];
        setAssignments(Array.isArray(raw) ? raw : []);
      })
      .catch(() => setAssignments([]))
      .finally(() => setLoading(false));
  }, [classId, token]);

  if (loading) {
    return <div className="flex justify-center py-4"><div className="w-5 h-5 border-2 border-aws-orange border-t-transparent rounded-full animate-spin" /></div>;
  }
  if (assignments.length === 0) {
    return <p className="text-sm text-gray-400 text-center py-4"><ClipboardList className="w-4 h-4 inline mr-1" />Belum ada tugas</p>;
  }
  return (
    <div className="space-y-2 max-h-48 overflow-y-auto">
      {assignments.map((a: any) => (
        <div key={a.id} className="flex items-center justify-between py-1.5">
          <div>
            <p className="text-sm text-gray-900">{a.title}</p>
            <p className="text-xs text-gray-400">{a.points} pts</p>
          </div>
          <span className={cn("px-2 py-0.5 rounded text-xs font-medium", a.isPublished ? "bg-green-50 text-aws-green" : "bg-gray-100 text-gray-500")}>
            {a.isPublished ? "Terbit" : "Draft"}
          </span>
        </div>
      ))}
    </div>
  );
}
