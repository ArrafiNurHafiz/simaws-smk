"use client";

import { useState, useEffect, useCallback } from "react";
import { useAuthStore } from "@/stores/authStore";
import { Toast, ToastType } from "@/components/shared/Toast";
import { cn } from "@/lib/utils";
import {
  Users, Search, Plus, Pencil, Trash2, Download, Upload,
  X, ChevronDown, RefreshCw, UserPlus, FileSpreadsheet,
  AlertCircle, UserX, KeyRound,
} from "lucide-react";

const API_URL = process.env.NEXT_PUBLIC_API_URL || "http://localhost:3000";

interface User {
  id: string;
  name: string;
  email: string;
  role: "SUPERADMIN" | "GURU" | "SISWA";
  status: "ACTIVE" | "INACTIVE";
  avatar: string | null;
}

const ROLE_LABELS: Record<string, string> = {
  SUPERADMIN: "Superadmin",
  GURU: "Guru",
  SISWA: "Siswa",
};

const ROLE_COLORS: Record<string, string> = {
  SUPERADMIN: "bg-purple-100 text-purple-700 border-purple-200",
  GURU: "bg-blue-100 text-blue-700 border-blue-200",
  SISWA: "bg-green-100 text-green-700 border-green-200",
};

const TAB_FILTERS = ["ALL", "SUPERADMIN", "GURU", "SISWA"] as const;
type TabFilter = typeof TAB_FILTERS[number];

export default function AdminUsers() {
  const { token } = useAuthStore();
  const [toast, setToast] = useState<{ message: string; type: ToastType } | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [users, setUsers] = useState<User[]>([]);
  const [search, setSearch] = useState("");
  const [activeTab, setActiveTab] = useState<TabFilter>("ALL");
  const [showAddModal, setShowAddModal] = useState(false);
  const [showEditModal, setShowEditModal] = useState(false);
  const [showDeleteConfirm, setShowDeleteConfirm] = useState<string | null>(null);
  const [showResetPassword, setShowResetPassword] = useState<string | null>(null);
  const [newPassword, setNewPassword] = useState<string | null>(null);
  const [editingUser, setEditingUser] = useState<User | null>(null);
  const [formData, setFormData] = useState({ name: "", email: "", password: "", role: "SISWA" });
  const [formErrors, setFormErrors] = useState<Record<string, string>>({});

  const fetchUsers = useCallback(async () => {
    try {
      setLoading(true);
      setError(null);
      const res = await fetch(`${API_URL}/api/admin/users`, {
        headers: { Authorization: `Bearer ${token}` },
      });
      if (!res.ok) throw new Error("Gagal memuat data pengguna");
      const json = await res.json();
      setUsers(json.data?.users ?? json.data ?? json.users ?? []);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Terjadi kesalahan");
    } finally {
      setLoading(false);
    }
  }, [token]);

  useEffect(() => { fetchUsers(); }, [fetchUsers]);

  const filteredUsers = users.filter((u) => {
    if (activeTab !== "ALL" && u.role !== activeTab) return false;
    if (search) {
      const q = search.toLowerCase();
      if (!u.name.toLowerCase().includes(q) && !u.email.toLowerCase().includes(q)) return false;
    }
    return true;
  });

  const validateForm = () => {
    const errs: Record<string, string> = {};
    if (!formData.name.trim()) errs.name = "Nama wajib diisi";
    if (!formData.email.trim()) errs.email = "Email wajib diisi";
    else if (!/\S+@\S+\.\S+/.test(formData.email)) errs.email = "Format email tidak valid";
    if (!editingUser && !formData.password.trim()) errs.password = "Password wajib diisi";
    else if (formData.password && formData.password.length < 6) errs.password = "Minimal 6 karakter";
    setFormErrors(errs);
    return Object.keys(errs).length === 0;
  };

  const handleAddUser = async () => {
    if (!validateForm()) return;
    try {
      const res = await fetch(`${API_URL}/api/admin/users`, {
        method: "POST",
        headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
        body: JSON.stringify(formData),
      });
      if (!res.ok) throw new Error("Gagal menambah pengguna");
      const json = await res.json();
      const newUser = json.data ?? json.user;
      if (newUser) {
        setUsers((prev) => [...prev, newUser]);
      }
      setShowAddModal(false);
      setFormData({ name: "", email: "", password: "", role: "SISWA" });
      setToast({ message: "Pengguna berhasil ditambahkan", type: "success" });
    } catch (e) {
      setToast({ message: e instanceof Error ? e.message : "Gagal menambah pengguna", type: "error" });
    }
  };

  const handleEditUser = async () => {
    if (!editingUser || !formData.name.trim()) return;
    try {
      const body: Record<string, unknown> = { name: formData.name };
      if (formData.password) body.password = formData.password;
      const res = await fetch(`${API_URL}/api/admin/users/${editingUser.id}`, {
        method: "PUT",
        headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
        body: JSON.stringify(body),
      });
      if (!res.ok) throw new Error("Gagal mengubah pengguna");
      const json = await res.json();
      const updated = json.data ?? json.user;
      if (updated) {
        setUsers((prev) => prev.map((u) => (u.id === editingUser.id ? updated : u)));
      }
      setShowEditModal(false);
      setEditingUser(null);
      setFormData({ name: "", email: "", password: "", role: "SISWA" });
      setToast({ message: "Pengguna berhasil diubah", type: "success" });
    } catch (e) {
      setToast({ message: e instanceof Error ? e.message : "Gagal mengubah pengguna", type: "error" });
    }
  };

  const handleDeleteUser = async (id: string) => {
    try {
      const res = await fetch(`${API_URL}/api/admin/users/${id}`, {
        method: "DELETE",
        headers: { Authorization: `Bearer ${token}` },
      });
      if (!res.ok) throw new Error("Gagal menghapus pengguna");
      setUsers((prev) => prev.filter((u) => u.id !== id));
      setShowDeleteConfirm(null);
      setToast({ message: "Pengguna berhasil dihapus", type: "success" });
    } catch (e) {
      setToast({ message: e instanceof Error ? e.message : "Gagal menghapus pengguna", type: "error" });
    }
  };

  const handleToggleStatus = async (user: User) => {
    const newStatus = user.status === "ACTIVE" ? "INACTIVE" : "ACTIVE";
    try {
      const res = await fetch(`${API_URL}/api/admin/users/${user.id}`, {
        method: "PUT",
        headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
        body: JSON.stringify({ status: newStatus }),
      });
      if (!res.ok) throw new Error("Gagal mengubah status");
      const json = await res.json();
      setUsers((prev) => prev.map((u) => (u.id === user.id ? (json.data ?? { ...u, status: newStatus }) : u)));
      setToast({ message: `Status ${user.name} menjadi ${newStatus === "ACTIVE" ? "Aktif" : "Nonaktif"}`, type: "success" });
    } catch (e) {
      setToast({ message: e instanceof Error ? e.message : "Gagal mengubah status", type: "error" });
    }
  };

  const handleResetPassword = async (id: string) => {
    try {
      const res = await fetch(`${API_URL}/api/admin/users/${id}/reset-password`, {
        method: "POST",
        headers: { Authorization: `Bearer ${token}` },
      });
      if (!res.ok) throw new Error("Gagal mereset password");
      const json = await res.json();
      setNewPassword(json.data?.password ?? json.password ?? "simaws123");
      setShowResetPassword(id);
    } catch (e) {
      setToast({ message: e instanceof Error ? e.message : "Gagal mereset password", type: "error" });
    }
  };

  const handleImportCSV = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const form = new FormData();
    form.append("file", file);
    try {
      const res = await fetch(`${API_URL}/api/admin/users/import`, {
        method: "POST",
        headers: { Authorization: `Bearer ${token}` },
        body: form,
      });
      if (!res.ok) throw new Error("Gagal import CSV");
      const json = await res.json();
      setToast({ message: `Berhasil import ${json.data?.count ?? 0} pengguna`, type: "success" });
      fetchUsers();
    } catch (e) {
      setToast({ message: e instanceof Error ? e.message : "Gagal import CSV", type: "error" });
    }
    e.target.value = "";
  };

  const handleExportExcel = async () => {
    try {
      const res = await fetch(`${API_URL}/api/admin/users/export`, {
        headers: { Authorization: `Bearer ${token}` },
      });
      if (!res.ok) throw new Error("Gagal export data");
      const blob = await res.blob();
      const url = window.URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = "data-pengguna.xlsx";
      a.click();
      window.URL.revokeObjectURL(url);
      setToast({ message: "Data berhasil di-export", type: "success" });
    } catch (e) {
      setToast({ message: e instanceof Error ? e.message : "Gagal export data", type: "error" });
    }
  };

  const openEdit = (user: User) => {
    setEditingUser(user);
    setFormData({ name: user.name, email: user.email, password: "", role: user.role });
    setShowEditModal(true);
  };

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setShowAddModal(false);
        setShowEditModal(false);
        setShowDeleteConfirm(null);
        setShowResetPassword(null);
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
          <h1 className="text-2xl font-bold text-gray-900">Pengguna</h1>
          <p className="text-sm text-gray-500 mt-1">Kelola semua pengguna SIMAWS-SMK</p>
        </div>
        <div className="flex items-center gap-2">
          <button
            onClick={() => {
              setFormData({ name: "", email: "", password: "", role: "SISWA" });
              setFormErrors({});
              setShowAddModal(true);
            }}
            className="flex items-center gap-2 px-4 py-2 bg-aws-orange text-white rounded-lg hover:bg-aws-orange-dark transition-colors text-sm"
            aria-label="Tambah pengguna"
          >
            <Plus className="w-4 h-4" />
            Tambah User
          </button>
          <label className="flex items-center gap-2 px-4 py-2 border border-gray-300 rounded-lg hover:bg-gray-50 transition-colors text-sm cursor-pointer" aria-label="Import CSV">
            <Upload className="w-4 h-4" />
            Import CSV
            <input type="file" accept=".csv" onChange={handleImportCSV} className="hidden" />
          </label>
          <button
            onClick={handleExportExcel}
            className="flex items-center gap-2 px-4 py-2 border border-gray-300 rounded-lg hover:bg-gray-50 transition-colors text-sm"
            aria-label="Export Excel"
          >
            <Download className="w-4 h-4" />
            Export
          </button>
        </div>
      </div>

      <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
        <div className="flex items-center gap-1 bg-gray-100 p-1 rounded-lg">
          {TAB_FILTERS.map((tab) => (
            <button
              key={tab}
              onClick={() => setActiveTab(tab)}
              className={cn(
                "px-4 py-1.5 rounded-md text-sm font-medium transition-colors",
                activeTab === tab
                  ? "bg-white text-gray-900 shadow-sm"
                  : "text-gray-500 hover:text-gray-700"
              )}
              aria-pressed={activeTab === tab}
            >
              {tab === "ALL" ? "Semua" : ROLE_LABELS[tab]}
            </button>
          ))}
        </div>
        <div className="relative w-full sm:w-64">
          <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-gray-400" />
          <input
            type="text"
            placeholder="Cari nama atau email..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="w-full pl-9 pr-4 py-2 bg-white border border-gray-300 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-aws-orange focus:border-transparent"
            aria-label="Cari pengguna"
          />
        </div>
      </div>

      {loading ? (
        <div className="bg-white rounded-xl border border-gray-200 overflow-hidden">
          <div className="divide-y divide-gray-100">
            {[...Array(5)].map((_, i) => (
              <div key={i} className="p-4 flex items-center gap-4">
                <div className="w-10 h-10 bg-gray-200 rounded-full animate-pulse" />
                <div className="flex-1 space-y-2">
                  <div className="h-4 w-32 bg-gray-200 rounded animate-pulse" />
                  <div className="h-3 w-48 bg-gray-100 rounded animate-pulse" />
                </div>
                <div className="h-6 w-16 bg-gray-200 rounded animate-pulse" />
              </div>
            ))}
          </div>
        </div>
      ) : error ? (
        <div className="flex flex-col items-center justify-center py-16 bg-white rounded-xl border border-gray-200">
          <AlertCircle className="w-12 h-12 text-red-400 mb-3" />
          <p className="text-gray-500 mb-4">{error}</p>
          <button onClick={fetchUsers} className="flex items-center gap-2 px-4 py-2 bg-aws-orange text-white rounded-lg hover:bg-aws-orange-dark transition-colors text-sm">
            <RefreshCw className="w-4 h-4" />
            Muat Ulang
          </button>
        </div>
      ) : filteredUsers.length === 0 ? (
        <div className="flex flex-col items-center justify-center py-16 bg-white rounded-xl border border-gray-200">
          <UserX className="w-12 h-12 text-gray-300 mb-3" />
          <p className="text-gray-500 font-medium">Belum ada user</p>
          <p className="text-sm text-gray-400 mt-1">
            {search ? "Tidak ada hasil untuk pencarian ini" : "Klik Tambah User untuk menambah pengguna baru"}
          </p>
        </div>
      ) : (
        <div className="bg-white rounded-xl border border-gray-200 overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full" role="table">
              <thead>
                <tr className="border-b border-gray-100 bg-gray-50">
                  <th className="text-left px-4 py-3 text-xs font-semibold text-gray-500 uppercase tracking-wider">User</th>
                  <th className="text-left px-4 py-3 text-xs font-semibold text-gray-500 uppercase tracking-wider">Email</th>
                  <th className="text-left px-4 py-3 text-xs font-semibold text-gray-500 uppercase tracking-wider">Role</th>
                  <th className="text-left px-4 py-3 text-xs font-semibold text-gray-500 uppercase tracking-wider">Status</th>
                  <th className="text-right px-4 py-3 text-xs font-semibold text-gray-500 uppercase tracking-wider">Aksi</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-50">
                {filteredUsers.map((user) => (
                  <tr key={user.id} className="hover:bg-gray-50 transition-colors" tabIndex={0} role="row">
                    <td className="px-4 py-3">
                      <div className="flex items-center gap-3">
                        <div className="w-9 h-9 bg-aws-orange rounded-full flex items-center justify-center text-white text-sm font-medium flex-shrink-0">
                          {user.name.charAt(0).toUpperCase()}
                        </div>
                        <span className="text-sm font-medium text-gray-900">{user.name}</span>
                      </div>
                    </td>
                    <td className="px-4 py-3 text-sm text-gray-500">{user.email}</td>
                    <td className="px-4 py-3">
                      <span className={cn("inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium border", ROLE_COLORS[user.role])}>
                        {ROLE_LABELS[user.role]}
                      </span>
                    </td>
                    <td className="px-4 py-3">
                      <button
                        onClick={() => handleToggleStatus(user)}
                        className={cn(
                          "inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-medium transition-colors",
                          user.status === "ACTIVE"
                            ? "bg-green-50 text-aws-green hover:bg-green-100"
                            : "bg-gray-100 text-gray-500 hover:bg-gray-200"
                        )}
                        aria-label={`Toggle status ${user.name}`}
                      >
                        <span className={cn("w-1.5 h-1.5 rounded-full", user.status === "ACTIVE" ? "bg-aws-green" : "bg-gray-400")} />
                        {user.status === "ACTIVE" ? "Aktif" : "Nonaktif"}
                      </button>
                    </td>
                    <td className="px-4 py-3 text-right">
                      <div className="flex items-center justify-end gap-1">
                        <button
                          onClick={() => openEdit(user)}
                          className="p-2 text-gray-400 hover:text-aws-blue hover:bg-blue-50 rounded-lg transition-colors"
                          aria-label={`Edit ${user.name}`}
                        >
                          <Pencil className="w-4 h-4" />
                        </button>
                        <button
                          onClick={() => { setShowResetPassword(null); handleResetPassword(user.id); }}
                          className="p-2 text-gray-400 hover:text-aws-orange hover:bg-orange-50 rounded-lg transition-colors"
                          aria-label={`Reset password ${user.name}`}
                        >
                          <KeyRound className="w-4 h-4" />
                        </button>
                        <button
                          onClick={() => setShowDeleteConfirm(user.id)}
                          className="p-2 text-gray-400 hover:text-aws-red hover:bg-red-50 rounded-lg transition-colors"
                          aria-label={`Hapus ${user.name}`}
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {showAddModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center" role="dialog" aria-modal="true" aria-label="Tambah pengguna">
          <div className="fixed inset-0 bg-black/40" onClick={() => setShowAddModal(false)} />
          <div className="relative bg-white rounded-xl shadow-xl border border-gray-200 p-6 w-full max-w-md mx-4">
            <div className="flex items-center justify-between mb-5">
              <h2 className="text-lg font-semibold text-gray-900">Tambah Pengguna</h2>
              <button onClick={() => setShowAddModal(false)} className="p-1 text-gray-400 hover:text-gray-600" aria-label="Tutup">
                <X className="w-5 h-5" />
              </button>
            </div>
            <div className="space-y-4">
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">Nama</label>
                <input
                  type="text"
                  value={formData.name}
                  onChange={(e) => setFormData({ ...formData, name: e.target.value })}
                  className={cn("w-full px-3 py-2 border rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-aws-orange", formErrors.name ? "border-red-300" : "border-gray-300")}
                  placeholder="Nama lengkap"
                  aria-label="Nama"
                />
                {formErrors.name && <p className="text-xs text-aws-red mt-1">{formErrors.name}</p>}
              </div>
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">Email</label>
                <input
                  type="email"
                  value={formData.email}
                  onChange={(e) => setFormData({ ...formData, email: e.target.value })}
                  className={cn("w-full px-3 py-2 border rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-aws-orange", formErrors.email ? "border-red-300" : "border-gray-300")}
                  placeholder="email@example.com"
                  aria-label="Email"
                />
                {formErrors.email && <p className="text-xs text-aws-red mt-1">{formErrors.email}</p>}
              </div>
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">Password</label>
                <input
                  type="password"
                  value={formData.password}
                  onChange={(e) => setFormData({ ...formData, password: e.target.value })}
                  className={cn("w-full px-3 py-2 border rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-aws-orange", formErrors.password ? "border-red-300" : "border-gray-300")}
                  placeholder="Minimal 6 karakter"
                  aria-label="Password"
                />
                {formErrors.password && <p className="text-xs text-aws-red mt-1">{formErrors.password}</p>}
              </div>
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">Role</label>
                <select
                  value={formData.role}
                  onChange={(e) => setFormData({ ...formData, role: e.target.value })}
                  className="w-full px-3 py-2 border border-gray-300 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-aws-orange"
                  aria-label="Role"
                >
                  <option value="SISWA">Siswa</option>
                  <option value="GURU">Guru</option>
                  <option value="SUPERADMIN">Superadmin</option>
                </select>
              </div>
            </div>
            <div className="flex justify-end gap-3 mt-6">
              <button onClick={() => setShowAddModal(false)} className="px-4 py-2 text-sm text-gray-700 border border-gray-300 rounded-lg hover:bg-gray-50 transition-colors">
                Batal
              </button>
              <button onClick={handleAddUser} className="px-4 py-2 text-sm text-white bg-aws-orange rounded-lg hover:bg-aws-orange-dark transition-colors">
                Simpan
              </button>
            </div>
          </div>
        </div>
      )}

      {showEditModal && editingUser && (
        <div className="fixed inset-0 z-50 flex items-center justify-center" role="dialog" aria-modal="true" aria-label="Edit pengguna">
          <div className="fixed inset-0 bg-black/40" onClick={() => setShowEditModal(false)} />
          <div className="relative bg-white rounded-xl shadow-xl border border-gray-200 p-6 w-full max-w-md mx-4">
            <div className="flex items-center justify-between mb-5">
              <h2 className="text-lg font-semibold text-gray-900">Edit Pengguna</h2>
              <button onClick={() => setShowEditModal(false)} className="p-1 text-gray-400 hover:text-gray-600" aria-label="Tutup">
                <X className="w-5 h-5" />
              </button>
            </div>
            <div className="space-y-4">
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">Nama</label>
                <input
                  type="text"
                  value={formData.name}
                  onChange={(e) => setFormData({ ...formData, name: e.target.value })}
                  className={cn("w-full px-3 py-2 border rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-aws-orange", formErrors.name ? "border-red-300" : "border-gray-300")}
                  aria-label="Nama"
                />
                {formErrors.name && <p className="text-xs text-aws-red mt-1">{formErrors.name}</p>}
              </div>
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">Email</label>
                <input
                  type="email"
                  value={formData.email}
                  disabled
                  className="w-full px-3 py-2 border border-gray-200 rounded-lg text-sm bg-gray-50 text-gray-500"
                  aria-label="Email"
                />
              </div>
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">Password Baru (kosongkan jika tidak diubah)</label>
                <input
                  type="password"
                  value={formData.password}
                  onChange={(e) => setFormData({ ...formData, password: e.target.value })}
                  className={cn("w-full px-3 py-2 border rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-aws-orange", formErrors.password ? "border-red-300" : "border-gray-300")}
                  placeholder="Biarkan kosong jika tidak diubah"
                  aria-label="Password baru"
                />
                {formErrors.password && <p className="text-xs text-aws-red mt-1">{formErrors.password}</p>}
              </div>
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">Role</label>
                <span className={cn("inline-flex items-center px-3 py-1.5 rounded-lg text-sm font-medium border", ROLE_COLORS[editingUser.role])}>
                  {ROLE_LABELS[editingUser.role]}
                </span>
              </div>
            </div>
            <div className="flex justify-end gap-3 mt-6">
              <button onClick={() => setShowEditModal(false)} className="px-4 py-2 text-sm text-gray-700 border border-gray-300 rounded-lg hover:bg-gray-50 transition-colors">
                Batal
              </button>
              <button onClick={handleEditUser} className="px-4 py-2 text-sm text-white bg-aws-orange rounded-lg hover:bg-aws-orange-dark transition-colors">
                Simpan
              </button>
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
              <h2 className="text-lg font-semibold text-gray-900">Hapus Pengguna?</h2>
              <p className="text-sm text-gray-500 mt-1">Tindakan ini tidak bisa dibatalkan.</p>
            </div>
            <div className="flex justify-end gap-3 mt-6">
              <button onClick={() => setShowDeleteConfirm(null)} className="px-4 py-2 text-sm text-gray-700 border border-gray-300 rounded-lg hover:bg-gray-50 transition-colors">
                Batal
              </button>
              <button onClick={() => handleDeleteUser(showDeleteConfirm)} className="px-4 py-2 text-sm text-white bg-aws-red rounded-lg hover:bg-red-700 transition-colors">
                Hapus
              </button>
            </div>
          </div>
        </div>
      )}

      {showResetPassword && newPassword && (
        <div className="fixed inset-0 z-50 flex items-center justify-center" role="dialog" aria-modal="true" aria-label="Password baru">
          <div className="fixed inset-0 bg-black/40" onClick={() => { setShowResetPassword(null); setNewPassword(null); }} />
          <div className="relative bg-white rounded-xl shadow-xl border border-gray-200 p-6 w-full max-w-sm mx-4">
            <div className="flex flex-col items-center text-center">
              <div className="w-12 h-12 bg-aws-orange/10 rounded-full flex items-center justify-center mb-3">
                <KeyRound className="w-6 h-6 text-aws-orange" />
              </div>
              <h2 className="text-lg font-semibold text-gray-900">Password Berhasil Direset</h2>
              <p className="text-sm text-gray-500 mt-1">Password baru untuk pengguna ini:</p>
              <div className="mt-3 w-full bg-gray-50 border border-gray-200 rounded-lg p-3">
                <code className="text-lg font-mono font-bold text-aws-orange">{newPassword}</code>
              </div>
              <p className="text-xs text-gray-400 mt-2">Salin password ini dan bagikan ke pengguna.</p>
            </div>
            <div className="flex justify-center mt-6">
              <button
                onClick={() => {
                  navigator.clipboard.writeText(newPassword);
                  setShowResetPassword(null);
                  setNewPassword(null);
                  setToast({ message: "Password berhasil disalin", type: "success" });
                }}
                className="px-4 py-2 text-sm text-white bg-aws-orange rounded-lg hover:bg-aws-orange-dark transition-colors"
              >
                Salin Password
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
