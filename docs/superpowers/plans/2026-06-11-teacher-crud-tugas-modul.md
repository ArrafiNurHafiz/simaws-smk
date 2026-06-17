# Teacher CRUD Tugas & Modul — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Beri guru CRUD penuh untuk tugas dan modul belajar via halaman teacher.

**Architecture:** Frontend-only changes (backend sudah support). Tambah komponen form reusable untuk create/edit assignment dan module. Modifikasi halaman list assignment yang ada. Buat halaman list module baru.

**Tech Stack:** Next.js 14 App Router, TypeScript, Tailwind CSS, shadcn/ui, Zustand

---

### Task 1: Sidebar — tambah navigasi Modul

**Files:**
- Modify: `frontend/src/components/shared/Sidebar.tsx:48-51`

- [ ] **Step 1: Tambah item "Modul" di teacher menu**

Old:
```tsx
const teacherItems = [
  { label: "Dashboard", href: "/teacher/dashboard", icon: <LayoutDashboard className="w-5 h-5" /> },
  { label: "Tugas", href: "/teacher/assignments", icon: <FileCheck className="w-5 h-5" /> },
];
```

New:
```tsx
const teacherItems = [
  { label: "Dashboard", href: "/teacher/dashboard", icon: <LayoutDashboard className="w-5 h-5" /> },
  { label: "Tugas", href: "/teacher/assignments", icon: <FileCheck className="w-5 h-5" /> },
  { label: "Modul", href: "/teacher/modules", icon: <BookOpen className="w-5 h-5" /> },
];
```

- [ ] **Step 2: Verifikasi**

```bash
grep -n "teacherItems" frontend/src/components/shared/Sidebar.tsx
```
Expected: item "Modul" muncul setelah "Tugas".

---

### Task 2: Halaman daftar Tugas — tambah aksi CRUD

**Files:**
- Modify: `frontend/src/app/teacher/assignments/page.tsx`

- [ ] **Step 1: Edit — tambah tombol "Buat Tugas Baru" di header**

Before line 76 (`<h1 className="text-2xl...">`), tambah div header dengan title + button:

```tsx
<div className="flex items-center justify-between">
  <div>
    <h1 className="text-2xl font-bold text-gray-900">Tugas</h1>
    <p className="text-gray-500 mt-1">Kelola tugas dan nilai pengumpulan siswa</p>
  </div>
  <button
    onClick={() => router.push("/teacher/assignments/create")}
    className="flex items-center gap-2 px-4 py-2 bg-aws-orange text-white rounded-lg hover:bg-aws-orange/90 transition-colors text-sm font-medium"
  >
    <Plus className="w-4 h-4" /> Buat Tugas Baru
  </button>
</div>
```

Replace:
```tsx
<div>
  <h1 className="text-2xl font-bold text-gray-900">Tugas</h1>
  <p className="text-gray-500 mt-1">Kelola tugas dan nilai pengumpulan siswa</p>
</div>
```

with the full header above.

- [ ] **Step 2: Import Plus icon** (if not imported)

Add `Plus` to the lucide-react imports:
```tsx
import { ..., Plus } from "lucide-react";
```

- [ ] **Step 3: Tambah tombol Edit, Hapus, Publish di tiap card**

In the card actions section (around line 139), replace the single "Lihat" button with a button group. After the existing conditional (ungraded/check icon), add:

```tsx
<div className="flex items-center gap-1">
  {!a.isPublished && (
    <button
      onClick={async () => {
        try {
          const res = await fetch(`${API_URL}/api/assignments/${a.id}`, {
            method: "PATCH",
            headers: { Authorization: `Bearer ${token}` },
          });
          if (!res.ok) throw new Error();
          fetchAssignments();
          setToast({ message: "Tugas dipublikasikan", type: "success" });
        } catch {
          setToast({ message: "Gagal mempublikasikan", type: "error" });
        }
      }}
      className="p-1.5 text-gray-400 hover:text-aws-green rounded-lg transition-colors"
      title="Publikasikan"
    >
      <ToggleRight className="w-4 h-4" />
    </button>
  )}
  <button
    onClick={() => router.push(`/teacher/assignments/${a.id}/edit`)}
    className="p-1.5 text-gray-400 hover:text-aws-orange rounded-lg transition-colors"
    title="Edit"
  >
    <FileText className="w-4 h-4" />
  </button>
  <button
    onClick={async () => {
      if (!confirm("Hapus tugas ini?")) return;
      try {
        const res = await fetch(`${API_URL}/api/assignments/${a.id}`, {
          method: "DELETE",
          headers: { Authorization: `Bearer ${token}` },
        });
        if (!res.ok) throw new Error();
        fetchAssignments();
        setToast({ message: "Tugas berhasil dihapus", type: "success" });
      } catch {
        setToast({ message: "Gagal menghapus tugas", type: "error" });
      }
    }}
    className="p-1.5 text-gray-400 hover:text-red-500 rounded-lg transition-colors"
    title="Hapus"
  >
    <Trash2 className="w-4 h-4" />
  </button>
  <button
    onClick={() => router.push(`/teacher/assignments/${a.id}`)}
    className="flex items-center gap-1.5 px-4 py-2 bg-aws-orange text-white text-sm rounded-lg font-medium hover:bg-aws-orange/90 transition-colors"
  >
    <Eye className="w-4 h-4" /> Lihat
  </button>
</div>
```

- [ ] **Step 4: Update imports**

Add `Plus, FileText, Trash2, ToggleRight` to the lucide-react import line.

- [ ] **Step 5: Update empty state message**

Old:
```tsx
<p className="text-gray-500">Buat tugas baru dari halaman admin.</p>
```

New:
```tsx
<p className="text-gray-500">Klik "Buat Tugas Baru" untuk membuat tugas.</p>
```

- [ ] **Step 6: Verifikasi**

```bash
grep -c "Buat Tugas Baru" frontend/src/app/teacher/assignments/page.tsx
grep -c "router.push.*create" frontend/src/app/teacher/assignments/page.tsx
grep -c "router.push.*edit" frontend/src/app/teacher/assignments/page.tsx
grep -c "DELETE" frontend/src/app/teacher/assignments/page.tsx
grep -c "PATCH" frontend/src/app/teacher/assignments/page.tsx
```
Expected: all counts >= 1.

---

### Task 3: AssignmentForm — komponen form create/edit tugas

**Files:**
- Create: `frontend/src/components/teacher/AssignmentForm.tsx`

- [ ] **Step 1: Buat AssignmentForm component**

```tsx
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
```

- [ ] **Step 2: Verifikasi**

```bash
wc -l frontend/src/components/teacher/AssignmentForm.tsx
```
Expected: > 200 lines.

---

### Task 4: Halaman Create Assignment dan Edit Assignment

**Files:**
- Create: `frontend/src/app/teacher/assignments/create/page.tsx`
- Create: `frontend/src/app/teacher/assignments/[id]/edit/page.tsx`

- [ ] **Step 1: Buat halaman create**

`frontend/src/app/teacher/assignments/create/page.tsx`:

```tsx
"use client";

import { useAuthStore } from "@/stores/authStore";
import { useEffect } from "react";
import { useRouter } from "next/navigation";
import AssignmentForm from "@/components/teacher/AssignmentForm";

export default function CreateAssignmentPage() {
  const router = useRouter();
  const { isAuthenticated, token } = useAuthStore();

  useEffect(() => {
    if (!isAuthenticated || !token) router.push("/login");
  }, [isAuthenticated, token, router]);

  if (!isAuthenticated || !token) return null;

  return <AssignmentForm />;
}
```

- [ ] **Step 2: Buat halaman edit**

`frontend/src/app/teacher/assignments/[id]/edit/page.tsx`:

```tsx
"use client";

import { useAuthStore } from "@/stores/authStore";
import { useEffect } from "react";
import { useRouter, useParams } from "next/navigation";
import AssignmentForm from "@/components/teacher/AssignmentForm";

export default function EditAssignmentPage() {
  const router = useRouter();
  const params = useParams();
  const { isAuthenticated, token } = useAuthStore();

  useEffect(() => {
    if (!isAuthenticated || !token) router.push("/login");
  }, [isAuthenticated, token, router]);

  if (!isAuthenticated || !token) return null;

  return <AssignmentForm assignmentId={params.id as string} />;
}
```

- [ ] **Step 3: Verifikasi**

```bash
ls frontend/src/app/teacher/assignments/create/page.tsx
ls frontend/src/app/teacher/assignments/\[id\]/edit/page.tsx
```
Expected: both files exist.

---

### Task 5: ModuleForm — komponen form create/edit modul

**Files:**
- Create: `frontend/src/components/teacher/ModuleForm.tsx`

- [ ] **Step 1: Buat ModuleForm component**

```tsx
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
          {moduleId ? "Simpan Perubahan" : "Buat Modul"}
        </button>
      </div>
    </div>
  );
}
```

- [ ] **Step 2: Verifikasi**

```bash
wc -l frontend/src/components/teacher/ModuleForm.tsx
```
Expected: > 150 lines.

---

### Task 6: Halaman daftar Modul

**Files:**
- Create: `frontend/src/app/teacher/modules/page.tsx`

- [ ] **Step 1: Buat halaman list modul guru**

```tsx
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
          <p className="text-gray-500">Klik "Buat Modul Baru" untuk membuat modul.</p>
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
                    className="p-1.5 text-gray-400 hover:text-aws-green rounded-lg transition-colors"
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
```

- [ ] **Step 2: Verifikasi**

```bash
ls frontend/src/app/teacher/modules/page.tsx
```
Expected: file exists.

---

### Task 7: Halaman Create Modul dan Edit Modul

**Files:**
- Create: `frontend/src/app/teacher/modules/create/page.tsx`
- Create: `frontend/src/app/teacher/modules/[id]/edit/page.tsx`

- [ ] **Step 1: Buat halaman create modul**

`frontend/src/app/teacher/modules/create/page.tsx`:

```tsx
"use client";

import { useAuthStore } from "@/stores/authStore";
import { useEffect } from "react";
import { useRouter } from "next/navigation";
import ModuleForm from "@/components/teacher/ModuleForm";

export default function CreateModulePage() {
  const router = useRouter();
  const { isAuthenticated, token } = useAuthStore();

  useEffect(() => {
    if (!isAuthenticated || !token) router.push("/login");
  }, [isAuthenticated, token, router]);

  if (!isAuthenticated || !token) return null;

  return <ModuleForm />;
}
```

- [ ] **Step 2: Buat halaman edit modul**

`frontend/src/app/teacher/modules/[id]/edit/page.tsx`:

```tsx
"use client";

import { useAuthStore } from "@/stores/authStore";
import { useEffect } from "react";
import { useRouter, useParams } from "next/navigation";
import ModuleForm from "@/components/teacher/ModuleForm";

export default function EditModulePage() {
  const router = useRouter();
  const params = useParams();
  const { isAuthenticated, token } = useAuthStore();

  useEffect(() => {
    if (!isAuthenticated || !token) router.push("/login");
  }, [isAuthenticated, token, router]);

  if (!isAuthenticated || !token) return null;

  return <ModuleForm moduleId={params.id as string} />;
}
```

- [ ] **Step 3: Verifikasi**

```bash
ls frontend/src/app/teacher/modules/create/page.tsx
ls frontend/src/app/teacher/modules/\[id\]/edit/page.tsx
```
Expected: both files exist.

---

### Task 8: Verifikasi build

- [ ] **Step 1: Build frontend**

```bash
cd frontend && npm run build 2>&1 | tail -20
```
Expected: build success, no errors.

- [ ] **Step 2: Build backend**

```bash
cd backend && npm run build 2>&1 | tail -10
```
Expected: build success, no errors.
