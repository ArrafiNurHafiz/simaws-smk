"use client";

import { useState, useEffect, useCallback } from "react";
import { useRouter } from "next/navigation";
import { useAuthStore } from "@/stores/authStore";
import { Toast, ToastType } from "@/components/shared/Toast";
import { cn } from "@/lib/utils";
import {
  PlusCircle, X, ArrowLeft, AlertCircle, Loader2,
} from "lucide-react";

const API_URL = process.env.NEXT_PUBLIC_API_URL || "http://localhost:3000";

const ASSIGNMENT_TYPES = ["PRACTICE", "AWS_SERVICE", "ESSAY", "MULTIPLE_CHOICE"] as const;
const VALIDATOR_TYPES = ["EQUAL", "CONTAINS", "REGEX", "JSON_PATH", "STATUS_CODE"] as const;

const TYPE_LABELS: Record<string, string> = {
  PRACTICE: "Praktik",
  AWS_SERVICE: "Layanan AWS",
  ESSAY: "Esai",
  MULTIPLE_CHOICE: "PG",
};

interface Validator {
  id: string;
  type: string;
  targetPath: string;
  expectedValue: string;
  hint1: string;
  hint2: string;
  hint3: string;
}

interface Props {
  assignmentId?: string;
}

export default function AssignmentForm({ assignmentId }: Props) {
  const router = useRouter();
  const { token } = useAuthStore();
  const [loading, setLoading] = useState(!!assignmentId);
  const [saving, setSaving] = useState(false);
  const [toast, setToast] = useState<{ message: string; type: ToastType } | null>(null);
  const [classes, setClasses] = useState<{ id: string; name: string }[]>([]);
  const [modules, setModules] = useState<{ id: string; title: string }[]>([]);

  const [formData, setFormData] = useState({
    title: "",
    description: "",
    type: "PRACTICE",
    points: "100",
    deadline: "",
    timeLimit: "60",
    classId: "",
    moduleId: "",
    isPublished: false,
  });
  const [validators, setValidators] = useState<Validator[]>([]);
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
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

  const fetchAssignment = useCallback(async () => {
    if (!assignmentId) return;
    try {
      const res = await fetch(`${API_URL}/api/assignments/${assignmentId}`, {
        headers: { Authorization: `Bearer ${token}` },
      });
      if (!res.ok) throw new Error("Gagal memuat data tugas");
      const json = await res.json();
      const a = json.data;
      setFormData({
        title: a.title,
        description: a.description ?? "",
        type: a.type,
        points: String(a.points),
        deadline: a.deadline ? a.deadline.slice(0, 16) : "",
        timeLimit: String(a.timeLimit ?? ""),
        classId: a.class?.id ?? "",
        moduleId: a.module?.id ?? "",
        isPublished: a.isPublished,
      });
      if (a.validators?.length) {
        setValidators(a.validators.map((v: any) => ({
          id: v.id,
          type: v.type,
          targetPath: v.targetPath,
          expectedValue: v.expectedValue,
          hint1: v.hint1 ?? "",
          hint2: v.hint2 ?? "",
          hint3: v.hint3 ?? "",
        })));
      }
    } catch (e) {
      setToast({ message: e instanceof Error ? e.message : "Gagal memuat data", type: "error" });
    } finally {
      setLoading(false);
    }
  }, [assignmentId, token]);

  useEffect(() => {
    fetchClasses();
    if (assignmentId) fetchAssignment();
    else setLoading(false);
  }, [fetchClasses, fetchAssignment, assignmentId]);

  useEffect(() => {
    if (!formData.classId) { setModules([]); return; }
    fetch(`${API_URL}/api/modules?classId=${formData.classId}`, {
      headers: { Authorization: `Bearer ${token}` },
    })
      .then((r) => r.ok && r.json())
      .then((json) => setModules(json?.data ?? []))
      .catch(() => {});
  }, [formData.classId, token]);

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

  const handleSubmit = async () => {
    const errs: Record<string, string> = {};
    if (!formData.title.trim()) errs.title = "Judul wajib diisi";
    if (!formData.description.trim()) errs.description = "Deskripsi wajib diisi";
    if (!formData.classId) errs.classId = "Pilih kelas";
    setFormErrors(errs);
    if (Object.keys(errs).length > 0) return;

    setSaving(true);
    const body = {
      ...formData,
      points: parseInt(formData.points) || 0,
      timeLimit: formData.timeLimit ? parseInt(formData.timeLimit) : null,
      deadline: formData.deadline || null,
      moduleId: formData.moduleId || null,
      validators: validators.filter((v) => v.targetPath && v.expectedValue),
    };

    try {
      const url = assignmentId
        ? `${API_URL}/api/assignments/${assignmentId}`
        : `${API_URL}/api/assignments`;
      const method = assignmentId ? "PUT" : "POST";
      const formBody = new FormData();
      formBody.append("data", JSON.stringify(body));
      if (selectedFile) formBody.append("baseFile", selectedFile);

      const res = await fetch(url, {
        method,
        headers: { Authorization: `Bearer ${token}` },
        body: formBody,
      });
      if (!res.ok) throw new Error(assignmentId ? "Gagal mengupdate tugas" : "Gagal membuat tugas");
      router.push("/teacher/assignments");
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
          <h1 className="text-2xl font-bold text-gray-900">{assignmentId ? "Edit Tugas" : "Buat Tugas Baru"}</h1>
          <p className="text-sm text-gray-500 mt-1">Lengkapi form di bawah untuk {assignmentId ? "mengubah" : "membuat"} tugas</p>
        </div>
      </div>

      <div className="bg-white rounded-xl border border-gray-200 p-6 space-y-5">
        <div>
          <label className="block text-sm font-medium text-gray-700 mb-1">Judul Tugas</label>
          <input
            type="text"
            value={formData.title}
            onChange={(e) => setFormData({ ...formData, title: e.target.value })}
            className={cn("w-full px-3 py-2 border rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-aws-orange", formErrors.title ? "border-red-300" : "border-gray-300")}
            placeholder="Contoh: Buat EC2 Instance"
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
            placeholder="Deskripsi tugas"
          />
          {formErrors.description && <p className="text-xs text-red-500 mt-1">{formErrors.description}</p>}
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">Tipe</label>
            <select
              value={formData.type}
              onChange={(e) => setFormData({ ...formData, type: e.target.value })}
              className="w-full px-3 py-2 border border-gray-300 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-aws-orange"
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
            />
          </div>
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">Deadline</label>
            <input
              type="datetime-local"
              value={formData.deadline}
              onChange={(e) => setFormData({ ...formData, deadline: e.target.value })}
              className="w-full px-3 py-2 border border-gray-300 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-aws-orange"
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
            />
          </div>
        </div>

        <div className="grid grid-cols-2 gap-4">
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">Kelas</label>
            <select
              value={formData.classId}
              onChange={(e) => setFormData({ ...formData, classId: e.target.value, moduleId: "" })}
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
            <label className="block text-sm font-medium text-gray-700 mb-1">Modul (opsional)</label>
            <select
              value={formData.moduleId}
              onChange={(e) => setFormData({ ...formData, moduleId: e.target.value })}
              className="w-full px-3 py-2 border border-gray-300 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-aws-orange"
              disabled={!formData.classId}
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
              className="flex items-center gap-1 text-sm text-aws-orange hover:text-aws-orange/80 font-medium"
            >
              <PlusCircle className="w-4 h-4" /> Tambah Validator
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
                  <button onClick={() => removeValidator(v.id)} className="p-1 text-gray-400 hover:text-red-500 rounded">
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
                    />
                  </div>
                  <div>
                    <label className="text-xs text-gray-500">Hint 2</label>
                    <input
                      type="text"
                      value={v.hint2}
                      onChange={(e) => updateValidator(v.id, "hint2", e.target.value)}
                      className="w-full px-2 py-1.5 border border-gray-300 rounded text-sm focus:outline-none focus:ring-2 focus:ring-aws-orange"
                    />
                  </div>
                  <div>
                    <label className="text-xs text-gray-500">Hint 3</label>
                    <input
                      type="text"
                      value={v.hint3}
                      onChange={(e) => updateValidator(v.id, "hint3", e.target.value)}
                      className="w-full px-2 py-1.5 border border-gray-300 rounded text-sm focus:outline-none focus:ring-2 focus:ring-aws-orange"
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
          />
        </div>

        <div className="flex items-center gap-2">
          <input
            type="checkbox"
            id="publish"
            checked={formData.isPublished}
            onChange={(e) => setFormData({ ...formData, isPublished: e.target.checked })}
            className="w-4 h-4 rounded border-gray-300 text-aws-orange focus:ring-aws-orange"
          />
          <label htmlFor="publish" className="text-sm text-gray-700">Publikasikan</label>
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
          {assignmentId ? "Simpan Perubahan" : "Buat Tugas"}
        </button>
      </div>
    </div>
  );
}
