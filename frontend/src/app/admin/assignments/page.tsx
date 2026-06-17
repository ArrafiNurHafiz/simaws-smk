"use client";

import { useState, useEffect, useCallback } from "react";
import { useAuthStore } from "@/stores/authStore";
import { Toast, ToastType } from "@/components/shared/Toast";
import { cn } from "@/lib/utils";
import {
  FileCheck, Plus, X, RefreshCw, Search, AlertCircle,
  Trash2, Download, Eye, PlusCircle,
} from "lucide-react";

const API_URL = process.env.NEXT_PUBLIC_API_URL || "http://localhost:3000";

interface Validator {
  id: string;
  type: string;
  targetPath: string;
  expectedValue: string;
  hint1: string;
  hint2: string;
  hint3: string;
}

interface Assignment {
  id: string;
  title: string;
  description: string;
  type: "PRACTICE" | "AWS_SERVICE" | "ESSAY";
  points: number;
  deadline: string;
  timeLimit: number;
  className?: string;
  moduleName?: string;
  isPublished: boolean;
  validatorCount: number;
  submissionCount: number;
}

interface Submission {
  id: string;
  studentName: string;
  status: "SUBMITTED" | "GRADED" | "LATE";
  score: number | null;
  submittedAt: string;
}

const ASSIGNMENT_TYPES = ["PRACTICE", "AWS_SERVICE", "ESSAY"] as const;
const VALIDATOR_TYPES = ["EQUAL", "CONTAINS", "REGEX", "JSON_PATH", "STATUS_CODE"] as const;

const TYPE_LABELS: Record<string, string> = {
  PRACTICE: "Praktik",
  AWS_SERVICE: "Layanan AWS",
  ESSAY: "Esai",
};

const TYPE_COLORS: Record<string, string> = {
  PRACTICE: "bg-blue-100 text-blue-700 border-blue-200",
  AWS_SERVICE: "bg-purple-100 text-purple-700 border-purple-200",
  ESSAY: "bg-green-100 text-green-700 border-green-200",
};

export default function AdminAssignments() {
  const { token } = useAuthStore();
  const [toast, setToast] = useState<{ message: string; type: ToastType } | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [assignments, setAssignments] = useState<Assignment[]>([]);
  const [modules, setModules] = useState<{ id: string; title: string }[]>([]);
  const [classes, setClasses] = useState<{ id: string; name: string }[]>([]);
  const [search, setSearch] = useState("");
  const [showEditor, setShowEditor] = useState(false);
  const [editingAssignment, setEditingAssignment] = useState<Assignment | null>(null);
  const [showDetail, setShowDetail] = useState<string | null>(null);
  const [submissions, setSubmissions] = useState<Submission[]>([]);
  const [showDeleteConfirm, setShowDeleteConfirm] = useState<string | null>(null);
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [manualScores, setManualScores] = useState<Record<string, string>>({});
  const [formData, setFormData] = useState({
    title: "", description: "", type: "PRACTICE", points: "100",
    deadline: "", timeLimit: "60", classId: "", moduleId: "",
    isPublished: false,
  });
  const [validators, setValidators] = useState<Validator[]>([]);
  const [formErrors, setFormErrors] = useState<Record<string, string>>({});

  const fetchAssignments = useCallback(async () => {
    try {
      setLoading(true);
      setError(null);
      const res = await fetch(`${API_URL}/api/admin/assignments`, {
        headers: { Authorization: `Bearer ${token}` },
      });
      if (!res.ok) throw new Error("Gagal memuat data tugas");
      const json = await res.json();
      setAssignments(json.data ?? json.assignments ?? []);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Terjadi kesalahan");
    } finally {
      setLoading(false);
    }
  }, [token]);

  const fetchMeta = useCallback(async () => {
    try {
      const [modRes, clsRes] = await Promise.all([
        fetch(`${API_URL}/api/admin/modules?select=id,title`, { headers: { Authorization: `Bearer ${token}` } }),
        fetch(`${API_URL}/api/admin/classes?select=id,name`, { headers: { Authorization: `Bearer ${token}` } }),
      ]);
      if (modRes.ok) { const json = await modRes.json(); setModules(Array.isArray(json.data) ? json.data : (json.data?.modules ?? json.modules ?? [])); }
      if (clsRes.ok) { const json = await clsRes.json(); setClasses(Array.isArray(json.data) ? json.data : (json.data?.classes ?? json.classes ?? [])); }
    } catch {}
  }, [token]);

  const fetchSubmissions = useCallback(async (assignmentId: string) => {
    try {
      const res = await fetch(`${API_URL}/api/admin/assignments/${assignmentId}/submissions`, {
        headers: { Authorization: `Bearer ${token}` },
      });
      if (res.ok) {
        const json = await res.json();
        setSubmissions(json.data ?? json.submissions ?? []);
        return;
      }
    } catch {}
  }, [token]);

  useEffect(() => { fetchAssignments(); fetchMeta(); }, [fetchAssignments, fetchMeta]);

  const filteredAssignments = assignments.filter((a) => {
    if (!search) return true;
    const q = search.toLowerCase();
    return a.title.toLowerCase().includes(q) || a.description.toLowerCase().includes(q);
  });

  const openEditor = (a?: Assignment) => {
    if (a) {
      setEditingAssignment(a);
      setFormData({
        title: a.title, description: a.description, type: a.type,
        points: String(a.points), deadline: a.deadline, timeLimit: String(a.timeLimit),
        classId: "", moduleId: "",
        isPublished: a.isPublished,
      });
    } else {
      setValidators([]);
      setEditingAssignment(null);
      setFormData({
        title: "", description: "", type: "PRACTICE", points: "100",
        deadline: "", timeLimit: "60", classId: "", moduleId: "",
        isPublished: false,
      });
    }
    setFormErrors({});
    setSelectedFile(null);
    setShowEditor(true);
  };

  const addValidator = () => {
    setValidators((prev) => [
      ...prev,
      { id: String(Date.now()), type: "EQUAL", targetPath: "", expectedValue: "", hint1: "", hint2: "", hint3: "" },
    ]);
  };

  const updateValidator = (id: string, field: keyof Validator, value: string) => {
    setValidators((prev) => prev.map((v) => (v.id === id ? { ...v, [field]: value } : v)));
  };

  const removeValidator = (id: string) => {
    setValidators((prev) => prev.filter((v) => v.id !== id));
  };

  const handleSave = async () => {
    const errs: Record<string, string> = {};
    if (!formData.title.trim()) errs.title = "Judul wajib diisi";
    if (!formData.description.trim()) errs.description = "Deskripsi wajib diisi";
    setFormErrors(errs);
    if (Object.keys(errs).length > 0) return;

    const body = {
      ...formData,
      points: parseInt(formData.points),
      timeLimit: parseInt(formData.timeLimit),
      deadline: formData.deadline || null,
      classId: formData.classId || null,
      moduleId: formData.moduleId || null,
      validators: validators.filter((v) => v.targetPath && v.expectedValue),
    };

    try {
      const url = editingAssignment
        ? `${API_URL}/api/admin/assignments/${editingAssignment.id}`
        : `${API_URL}/api/admin/assignments`;
      const method = editingAssignment ? "PUT" : "POST";

      const formBody = new FormData();
      formBody.append("data", JSON.stringify(body));
      if (selectedFile) formBody.append("baseFile", selectedFile);

      const res = await fetch(url, {
        method,
        headers: { Authorization: `Bearer ${token}` },
        body: formBody,
      });
      if (!res.ok) throw new Error(editingAssignment ? "Gagal mengupdate tugas" : "Gagal membuat tugas");
      const json = await res.json();

      if (editingAssignment) {
        setAssignments((prev) => prev.map((a) => (a.id === editingAssignment.id ? (json.data ?? json.assignment ?? { ...editingAssignment, ...body }) : a)));
      } else {
        const newA = json.data ?? json.assignment ?? { ...body, id: String(Date.now()), validatorCount: body.validators.length, submissionCount: 0 };
        setAssignments((prev) => [...prev, newA]);
      }
      setShowEditor(false);
      setEditingAssignment(null);
      setToast({ message: editingAssignment ? "Tugas berhasil diupdate" : "Tugas berhasil dibuat", type: "success" });
    } catch (e) {
      setToast({ message: e instanceof Error ? e.message : "Gagal menyimpan tugas", type: "error" });
    }
  };

  const handleDelete = async (id: string) => {
    try {
      const res = await fetch(`${API_URL}/api/admin/assignments/${id}`, {
        method: "DELETE",
        headers: { Authorization: `Bearer ${token}` },
      });
      if (!res.ok) throw new Error("Gagal menghapus tugas");
      setAssignments((prev) => prev.filter((a) => a.id !== id));
      setShowDeleteConfirm(null);
      setToast({ message: "Tugas berhasil dihapus", type: "success" });
    } catch (e) {
      setToast({ message: e instanceof Error ? e.message : "Gagal menghapus tugas", type: "error" });
    }
  };

  const handleManualGrade = async (submissionId: string) => {
    const scoreStr = manualScores[submissionId];
    if (!scoreStr) return;
    const score = parseInt(scoreStr);
    if (isNaN(score)) return;
    try {
      const res = await fetch(`${API_URL}/api/admin/assignments/submissions/${submissionId}/grade`, {
        method: "PUT",
        headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
        body: JSON.stringify({ score }),
      });
      if (!res.ok) throw new Error("Gagal memberi nilai");
      setSubmissions((prev) => prev.map((s) => (s.id === submissionId ? { ...s, score, status: "GRADED" } : s)));
      setToast({ message: "Nilai berhasil disimpan", type: "success" });
    } catch (e) {
      setToast({ message: e instanceof Error ? e.message : "Gagal memberi nilai", type: "error" });
    }
  };

  const handleExportGrades = async (assignmentId: string) => {
    try {
      const res = await fetch(`${API_URL}/api/admin/assignments/${assignmentId}/grades/export`, {
        headers: { Authorization: `Bearer ${token}` },
      });
      if (!res.ok) throw new Error("Gagal export nilai");
      const blob = await res.blob();
      const url = window.URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `nilai-${assignmentId}.xlsx`;
      a.click();
      window.URL.revokeObjectURL(url);
      setToast({ message: "Nilai berhasil di-export", type: "success" });
    } catch {
      setToast({ message: "Gagal mengexport nilai. Coba lagi nanti.", type: "error" });
    }
  };

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setShowEditor(false);
        setShowDetail(null);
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
          <h1 className="text-2xl font-bold text-gray-900">Tugas</h1>
          <p className="text-sm text-gray-500 mt-1">Kelola tugas pembelajaran SIMAWS-SMK</p>
        </div>
        <div className="flex items-center gap-2">
          <button
            onClick={() => openEditor()}
            className="flex items-center gap-2 px-4 py-2 bg-aws-orange text-white rounded-lg hover:bg-aws-orange-dark transition-colors text-sm"
            aria-label="Buat tugas"
          >
            <Plus className="w-4 h-4" />
            Buat Tugas
          </button>
        </div>
      </div>

      <div className="relative w-full sm:w-64">
        <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-gray-400" />
        <input
          type="text"
          placeholder="Cari tugas..."
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          className="w-full pl-9 pr-4 py-2 bg-white border border-gray-300 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-aws-orange focus:border-transparent"
          aria-label="Cari tugas"
        />
      </div>

      {loading ? (
        <div className="space-y-3">
          {[...Array(3)].map((_, i) => (
            <div key={i} className="bg-white rounded-xl border border-gray-200 p-5">
              <div className="h-5 w-48 bg-gray-200 rounded animate-pulse mb-2" />
              <div className="h-4 w-64 bg-gray-100 rounded animate-pulse mb-3" />
              <div className="flex gap-2">
                <div className="h-6 w-16 bg-gray-200 rounded animate-pulse" />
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
          <button onClick={fetchAssignments} className="flex items-center gap-2 px-4 py-2 bg-aws-orange text-white rounded-lg hover:bg-aws-orange-dark transition-colors text-sm">
            <RefreshCw className="w-4 h-4" />
            Muat Ulang
          </button>
        </div>
      ) : filteredAssignments.length === 0 ? (
        <div className="flex flex-col items-center justify-center py-16 bg-white rounded-xl border border-gray-200">
          <FileCheck className="w-12 h-12 text-gray-300 mb-3" />
          <p className="text-gray-500 font-medium">Belum ada tugas</p>
          <p className="text-sm text-gray-400 mt-1">
            {search ? "Tidak ada hasil untuk pencarian ini" : "Klik Buat Tugas untuk membuat tugas baru"}
          </p>
        </div>
      ) : (
        <div className="space-y-3">
          {filteredAssignments.map((a) => (
            <div key={a.id} className="bg-white rounded-xl border border-gray-200 p-5 hover:shadow-sm transition-shadow">
              <div className="flex items-start justify-between">
                <div className="flex-1 min-w-0">
                  <div className="flex items-center gap-2 mb-1">
                    <h3 className="font-semibold text-gray-900">{a.title}</h3>
                    <span className={cn("inline-flex items-center px-2 py-0.5 rounded-full text-xs font-medium border", TYPE_COLORS[a.type])}>
                      {TYPE_LABELS[a.type]}
                    </span>
                    <span className={cn("px-2 py-0.5 rounded-full text-xs font-medium", a.isPublished ? "bg-green-50 text-aws-green" : "bg-gray-100 text-gray-500")}>
                      {a.isPublished ? "Published" : "Draft"}
                    </span>
                  </div>
                  <p className="text-sm text-gray-500 truncate">{a.description}</p>
                  <div className="flex items-center gap-4 mt-2 text-xs text-gray-400">
                    <span>{a.points} poin</span>
                    {a.deadline && <span>Tenggat: {new Date(a.deadline).toLocaleDateString("id")}</span>}
                    {a.timeLimit > 0 && <span>Batas waktu: {a.timeLimit} menit</span>}
                    {a.className && <span>Kelas: {a.className}</span>}
                    {a.moduleName && <span>Modul: {a.moduleName}</span>}
                    <span>{a.submissionCount} pengumpulan</span>
                    <span>{a.validatorCount} validator</span>
                  </div>
                </div>
                <div className="flex items-center gap-1 ml-4 flex-shrink-0">
                  <button
                    onClick={() => { setShowDetail(a.id); fetchSubmissions(a.id); }}
                    className="p-2 text-gray-400 hover:text-aws-blue hover:bg-blue-50 rounded-lg transition-colors"
                    aria-label="Detail"
                  >
                    <Eye className="w-4 h-4" />
                  </button>
                  <button
                    onClick={() => openEditor(a)}
                    className="p-2 text-gray-400 hover:text-aws-orange hover:bg-orange-50 rounded-lg transition-colors"
                    aria-label="Edit"
                  >
                    <FileCheck className="w-4 h-4" />
                  </button>
                  <button
                    onClick={() => setShowDeleteConfirm(a.id)}
                    className="p-2 text-gray-400 hover:text-aws-red hover:bg-red-50 rounded-lg transition-colors"
                    aria-label="Hapus"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              </div>
            </div>
          ))}
        </div>
      )}

      {showEditor && (
        <div className="fixed inset-0 z-50 flex items-start justify-center pt-10 pb-10 overflow-y-auto" role="dialog" aria-modal="true" aria-label="Editor tugas">
          <div className="fixed inset-0 bg-black/40" onClick={() => setShowEditor(false)} />
          <div className="relative bg-white rounded-xl shadow-xl border border-gray-200 p-6 w-full max-w-3xl mx-4">
            <div className="flex items-center justify-between mb-5">
              <h2 className="text-lg font-semibold text-gray-900">
                {editingAssignment ? "Edit Tugas" : "Buat Tugas Baru"}
              </h2>
              <button onClick={() => setShowEditor(false)} className="p-1 text-gray-400 hover:text-gray-600" aria-label="Tutup">
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="max-h-[60vh] overflow-y-auto pr-2 space-y-4">
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">Judul Tugas</label>
                <input
                  type="text"
                  value={formData.title}
                  onChange={(e) => setFormData({ ...formData, title: e.target.value })}
                  className={cn("w-full px-3 py-2 border rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-aws-orange", formErrors.title ? "border-red-300" : "border-gray-300")}
                  placeholder="Contoh: Buat EC2 Instance"
                  aria-label="Judul tugas"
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
                  placeholder="Deskripsi tugas"
                  aria-label="Deskripsi"
                />
                {formErrors.description && <p className="text-xs text-aws-red mt-1">{formErrors.description}</p>}
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1">Tipe</label>
                  <select
                    value={formData.type}
                    onChange={(e) => setFormData({ ...formData, type: e.target.value })}
                    className="w-full px-3 py-2 border border-gray-300 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-aws-orange"
                    aria-label="Tipe"
                  >
                    {ASSIGNMENT_TYPES.map((t) => (
                      <option key={t} value={t}>{TYPE_LABELS[t]}</option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1">Poin</label>
                  <input
                    type="number"
                    value={formData.points}
                    onChange={(e) => setFormData({ ...formData, points: e.target.value })}
                    className="w-full px-3 py-2 border border-gray-300 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-aws-orange"
                    min={0}
                    aria-label="Poin"
                  />
                </div>
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1">Deadline</label>
                  <input
                    type="datetime-local"
                    value={formData.deadline}
                    onChange={(e) => setFormData({ ...formData, deadline: e.target.value })}
                    className="w-full px-3 py-2 border border-gray-300 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-aws-orange"
                    aria-label="Deadline"
                  />
                </div>
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1">Batas Waktu (menit)</label>
                  <input
                    type="number"
                    value={formData.timeLimit}
                    onChange={(e) => setFormData({ ...formData, timeLimit: e.target.value })}
                    className="w-full px-3 py-2 border border-gray-300 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-aws-orange"
                    min={0}
                    placeholder="0 = tidak terbatas"
                    aria-label="Batas waktu"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1">Kelas (opsional)</label>
                  <select
                    value={formData.classId}
                    onChange={(e) => setFormData({ ...formData, classId: e.target.value })}
                    className="w-full px-3 py-2 border border-gray-300 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-aws-orange"
                    aria-label="Kelas"
                  >
                    <option value="">Semua kelas</option>
                    {classes.map((c) => (
                      <option key={c.id} value={c.id}>{c.name}</option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1">Modul (opsional)</label>
                  <select
                    value={formData.moduleId}
                    onChange={(e) => setFormData({ ...formData, moduleId: e.target.value })}
                    className="w-full px-3 py-2 border border-gray-300 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-aws-orange"
                    aria-label="Modul"
                  >
                    <option value="">Tanpa modul</option>
                    {modules.map((m) => (
                      <option key={m.id} value={m.id}>{m.title}</option>
                    ))}
                  </select>
                </div>
              </div>

              <div>
                <div className="flex items-center justify-between mb-2">
                  <label className="block text-sm font-medium text-gray-700">Validator</label>
                  <button
                    onClick={addValidator}
                    className="flex items-center gap-1 text-sm text-aws-orange hover:text-aws-orange-dark font-medium"
                    aria-label="Tambah validator"
                  >
                    <PlusCircle className="w-4 h-4" />
                    Tambah Validator
                  </button>
                </div>
                {validators.length === 0 && (
                  <p className="text-sm text-gray-400 italic">Belum ada validator. Klik Tambah Validator untuk menambah.</p>
                )}
                <div className="space-y-3">
                  {validators.map((v, i) => (
                    <div key={v.id} className="p-3 border border-gray-200 rounded-lg bg-gray-50">
                      <div className="flex items-center justify-between mb-2">
                        <span className="text-xs font-medium text-gray-500">Validator {i + 1}</span>
                        <button
                          onClick={() => removeValidator(v.id)}
                          className="p-1 text-gray-400 hover:text-aws-red rounded"
                          aria-label="Hapus validator"
                        >
                          <X className="w-4 h-4" />
                        </button>
                      </div>
                      <div className="grid grid-cols-2 gap-2 mb-2">
                        <div>
                          <label className="text-xs text-gray-500">Tipe</label>
                          <select
                            value={v.type}
                            onChange={(e) => updateValidator(v.id, "type", e.target.value)}
                            className="w-full px-2 py-1.5 border border-gray-300 rounded text-sm focus:outline-none focus:ring-2 focus:ring-aws-orange"
                            aria-label="Tipe validator"
                          >
                            {VALIDATOR_TYPES.map((t) => (
                              <option key={t} value={t}>{t}</option>
                            ))}
                          </select>
                        </div>
                        <div>
                          <label className="text-xs text-gray-500">Target Path</label>
                          <input
                            type="text"
                            value={v.targetPath}
                            onChange={(e) => updateValidator(v.id, "targetPath", e.target.value)}
                            className="w-full px-2 py-1.5 border border-gray-300 rounded text-sm focus:outline-none focus:ring-2 focus:ring-aws-orange"
                            placeholder="/home/siswa/tugas1/output.txt"
                            aria-label="Target path"
                          />
                        </div>
                      </div>
                      <div>
                        <label className="text-xs text-gray-500">Expected Value</label>
                        <input
                          type="text"
                          value={v.expectedValue}
                          onChange={(e) => updateValidator(v.id, "expectedValue", e.target.value)}
                          className="w-full px-2 py-1.5 border border-gray-300 rounded text-sm focus:outline-none focus:ring-2 focus:ring-aws-orange"
                          placeholder="Nilai yang diharapkan"
                          aria-label="Expected value"
                        />
                      </div>
                      <div className="grid grid-cols-3 gap-2 mt-2">
                        <div>
                          <label className="text-xs text-gray-500">Hint 1</label>
                          <input
                            type="text"
                            value={v.hint1}
                            onChange={(e) => updateValidator(v.id, "hint1", e.target.value)}
                            className="w-full px-2 py-1.5 border border-gray-300 rounded text-sm focus:outline-none focus:ring-2 focus:ring-aws-orange"
                            aria-label="Hint 1"
                          />
                        </div>
                        <div>
                          <label className="text-xs text-gray-500">Hint 2</label>
                          <input
                            type="text"
                            value={v.hint2}
                            onChange={(e) => updateValidator(v.id, "hint2", e.target.value)}
                            className="w-full px-2 py-1.5 border border-gray-300 rounded text-sm focus:outline-none focus:ring-2 focus:ring-aws-orange"
                            aria-label="Hint 2"
                          />
                        </div>
                        <div>
                          <label className="text-xs text-gray-500">Hint 3</label>
                          <input
                            type="text"
                            value={v.hint3}
                            onChange={(e) => updateValidator(v.id, "hint3", e.target.value)}
                            className="w-full px-2 py-1.5 border border-gray-300 rounded text-sm focus:outline-none focus:ring-2 focus:ring-aws-orange"
                            aria-label="Hint 3"
                          />
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              </div>

              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">File Basis (opsional)</label>
                <input
                  type="file"
                  onChange={(e) => setSelectedFile(e.target.files?.[0] ?? null)}
                  className="w-full text-sm text-gray-500 file:mr-3 file:py-2 file:px-4 file:rounded-lg file:border-0 file:text-sm file:font-medium file:bg-aws-orange/10 file:text-aws-orange hover:file:bg-aws-orange/20"
                  aria-label="Upload file"
                />
              </div>

              <div className="flex items-center gap-2">
                <input
                  type="checkbox"
                  id="publish-assignment"
                  checked={formData.isPublished}
                  onChange={(e) => setFormData({ ...formData, isPublished: e.target.checked })}
                  className="w-4 h-4 rounded border-gray-300 text-aws-orange focus:ring-aws-orange"
                />
                <label htmlFor="publish-assignment" className="text-sm text-gray-700">Publikasikan</label>
              </div>
            </div>

            <div className="flex justify-end gap-3 mt-6 pt-4 border-t border-gray-100">
              <button onClick={() => setShowEditor(false)} className="px-4 py-2 text-sm text-gray-700 border border-gray-300 rounded-lg hover:bg-gray-50 transition-colors">
                Batal
              </button>
              <button onClick={handleSave} className="px-4 py-2 text-sm text-white bg-aws-orange rounded-lg hover:bg-aws-orange-dark transition-colors">
                {editingAssignment ? "Update" : "Simpan"}
              </button>
            </div>
          </div>
        </div>
      )}

      {showDetail && (
        <div className="fixed inset-0 z-50 flex items-start justify-center pt-10 pb-10 overflow-y-auto" role="dialog" aria-modal="true" aria-label="Detail tugas">
          <div className="fixed inset-0 bg-black/40" onClick={() => setShowDetail(null)} />
          <div className="relative bg-white rounded-xl shadow-xl border border-gray-200 p-6 w-full max-w-3xl mx-4">
            <div className="flex items-center justify-between mb-5">
              <h2 className="text-lg font-semibold text-gray-900">Pengumpulan Tugas</h2>
              <div className="flex items-center gap-2">
                <button
                  onClick={() => handleExportGrades(showDetail)}
                  className="flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium border border-gray-300 rounded-lg hover:bg-gray-50"
                  aria-label="Export nilai"
                >
                  <Download className="w-3.5 h-3.5" />
                  Export Nilai
                </button>
                <button onClick={() => setShowDetail(null)} className="p-1 text-gray-400 hover:text-gray-600" aria-label="Tutup">
                  <X className="w-5 h-5" />
                </button>
              </div>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full" role="table">
                <thead>
                  <tr className="border-b border-gray-100 bg-gray-50">
                    <th className="text-left px-4 py-3 text-xs font-semibold text-gray-500 uppercase tracking-wider">Siswa</th>
                    <th className="text-left px-4 py-3 text-xs font-semibold text-gray-500 uppercase tracking-wider">Status</th>
                    <th className="text-left px-4 py-3 text-xs font-semibold text-gray-500 uppercase tracking-wider">Nilai</th>
                    <th className="text-left px-4 py-3 text-xs font-semibold text-gray-500 uppercase tracking-wider">Dikumpulkan</th>
                    <th className="text-right px-4 py-3 text-xs font-semibold text-gray-500 uppercase tracking-wider">Aksi</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-gray-50">
                  {submissions.length === 0 ? (
                    <tr>
                      <td colSpan={5} className="px-4 py-8 text-center text-sm text-gray-400">
                        Belum ada pengumpulan
                      </td>
                    </tr>
                  ) : (
                    submissions.map((s) => (
                      <tr key={s.id} className="hover:bg-gray-50 transition-colors">
                        <td className="px-4 py-3 text-sm font-medium text-gray-900">{s.studentName}</td>
                        <td className="px-4 py-3">
                          <span className={cn(
                            "px-2 py-0.5 rounded-full text-xs font-medium",
                            s.status === "GRADED" ? "bg-green-50 text-aws-green" :
                            s.status === "LATE" ? "bg-red-50 text-aws-red" :
                            "bg-yellow-50 text-yellow-700"
                          )}>
                            {s.status === "GRADED" ? "Dinilai" : s.status === "LATE" ? "Terlambat" : "Dikumpulkan"}
                          </span>
                        </td>
                        <td className="px-4 py-3">
                          {s.status === "GRADED" || s.score !== null ? (
                            <span className="text-sm font-medium text-gray-900">{s.score}</span>
                          ) : (
                            <div className="flex items-center gap-2">
                              <input
                                type="number"
                                className="w-20 px-2 py-1 border border-gray-300 rounded text-sm"
                                placeholder="Nilai"
                                aria-label="Input nilai"
                                value={manualScores[s.id] ?? ""}
                                onChange={(e) => setManualScores((prev) => ({ ...prev, [s.id]: e.target.value }))}
                              />
                              <button
                                onClick={() => handleManualGrade(s.id)}
                                className="px-2 py-1 text-xs font-medium bg-aws-orange text-white rounded hover:bg-aws-orange-dark transition-colors"
                                aria-label="Simpan nilai"
                              >
                                Simpan
                              </button>
                            </div>
                          )}
                        </td>
                        <td className="px-4 py-3 text-sm text-gray-500">{s.submittedAt}</td>
                        <td className="px-4 py-3 text-right">
                          <span className={cn(
                            "px-2 py-0.5 rounded-full text-xs font-medium",
                            s.status === "GRADED" ? "bg-green-50 text-aws-green" :
                            s.status === "LATE" ? "bg-red-50 text-aws-red" :
                            "bg-yellow-50 text-yellow-700"
                          )}>
                            {s.status === "GRADED" ? "Dinilai" : s.status === "LATE" ? "Terlambat" : "Dikumpulkan"}
                          </span>
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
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
              <h2 className="text-lg font-semibold text-gray-900">Hapus Tugas?</h2>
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
