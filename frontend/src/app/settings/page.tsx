"use client";

import { useEffect, useState, useCallback } from "react";
import { useRouter } from "next/navigation";
import { useAuthStore } from "@/stores/authStore";
import { Toast, showToast, type ToastType } from "@/components/shared/Toast";
import { ArrowLeft, User, Bell, Monitor, ChevronRight } from "lucide-react";
import Link from "next/link";
import { cn } from "@/lib/utils";

const API_URL = process.env.NEXT_PUBLIC_API_URL || "http://localhost:3000";

const tabs = [
  { id: "profile", label: "Profil", icon: <User className="w-5 h-5" /> },
  { id: "notifications", label: "Notifikasi", icon: <Bell className="w-5 h-5" /> },
  { id: "appearance", label: "Tampilan", icon: <Monitor className="w-5 h-5" /> },
] as const;

type TabId = typeof tabs[number]["id"];

export default function SettingsPage() {
  const router = useRouter();
  const { user, token, isAuthenticated } = useAuthStore();
  const [mounted, setMounted] = useState(false);
  const [activeTab, setActiveTab] = useState<TabId>("profile");
  const [toast, setToast] = useState<{ message: string; type: ToastType } | null>(null);
  const [saving, setSaving] = useState(false);

  const [name, setName] = useState("");
  const [email, setEmail] = useState("");

  useEffect(() => {
    setMounted(true);
    if (user) {
      setName(user.name || "");
      setEmail(user.email || "");
    }
  }, [user]);

  useEffect(() => {
    if (!mounted || typeof window === "undefined") return;
    if (!isAuthenticated) router.push("/login");
  }, [isAuthenticated, router, mounted]);

  const handleSaveProfile = async () => {
    if (!token) return;
    setSaving(true);
    try {
      const res = await fetch(`${API_URL}/api/student/profile`, {
        method: "PATCH",
        headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
        body: JSON.stringify({ name }),
      });
      if (!res.ok) throw new Error("Gagal menyimpan profil");
      showToast(setToast, "Profil berhasil diperbarui", "success");
    } catch (e) {
      showToast(setToast, e instanceof Error ? e.message : "Gagal menyimpan", "error");
    } finally {
      setSaving(false);
    }
  };

  if (!mounted || !isAuthenticated) return null;

  return (
    <div className="max-w-4xl mx-auto space-y-6">
      {toast && <Toast message={toast.message} type={toast.type} onClose={() => setToast(null)} />}

      <div className="flex items-center gap-4">
        <Link href="/" className="p-2 hover:bg-gray-100 rounded-lg transition-colors">
          <ArrowLeft className="w-5 h-5" />
        </Link>
        <div>
          <h1 className="text-2xl font-bold text-gray-900">Pengaturan</h1>
          <p className="text-gray-500 mt-1">Kelola pengaturan akun kamu</p>
        </div>
      </div>

      <div className="flex gap-1 bg-gray-100 p-1 rounded-xl w-fit">
        {tabs.map((tab) => (
          <button key={tab.id} onClick={() => setActiveTab(tab.id)}
            className={cn(
              "flex items-center gap-2 px-4 py-2 rounded-lg text-sm font-medium transition-colors",
              activeTab === tab.id ? "bg-white text-gray-900 shadow-sm" : "text-gray-500 hover:text-gray-700"
            )}>
            {tab.icon} {tab.label}
          </button>
        ))}
      </div>

      {activeTab === "profile" && (
        <div className="bg-white rounded-xl border border-gray-200 p-6 space-y-5">
          <div className="flex items-center gap-4 pb-5 border-b border-gray-100">
            <div className="w-14 h-14 rounded-full bg-orange-100 flex items-center justify-center">
              <span className="text-xl font-bold text-aws-orange">{(user?.name || "?").charAt(0)}</span>
            </div>
            <div>
              <p className="text-sm font-medium text-gray-900">{user?.name}</p>
              <p className="text-xs text-gray-500">{user?.email}</p>
              <p className="text-xs text-gray-400 mt-0.5 capitalize">{user?.role?.toLowerCase()}</p>
            </div>
          </div>

          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">Nama Lengkap</label>
            <input type="text" value={name} onChange={(e) => setName(e.target.value)}
              className="w-full px-4 py-2.5 border border-gray-200 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-aws-orange" />
          </div>

          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">Email</label>
            <input type="email" value={email} disabled
              className="w-full px-4 py-2.5 border border-gray-200 rounded-xl text-sm bg-gray-50 text-gray-400 cursor-not-allowed" />
            <p className="text-xs text-gray-400 mt-1">Email tidak dapat diubah</p>
          </div>

          <button onClick={handleSaveProfile} disabled={saving}
            className={cn(
              "px-6 py-2.5 rounded-xl font-medium text-sm transition-colors",
              saving ? "bg-gray-200 text-gray-400 cursor-not-allowed" : "bg-aws-orange text-white hover:bg-aws-orange/90"
            )}>
            {saving ? "Menyimpan..." : "Simpan Perubahan"}
          </button>
        </div>
      )}

      {activeTab === "notifications" && (
        <div className="bg-white rounded-xl border border-gray-200 p-6">
          <div className="space-y-4">
            {[
              { label: "Notifikasi Tugas", desc: "Pengumuman tugas baru dan deadline", enabled: true },
              { label: "Notifikasi Nilai", desc: "Pemberitahuan saat tugas dinilai", enabled: true },
              { label: "Pengumuman Kelas", desc: "Informasi dari guru kelas", enabled: true },
              { label: "Tips Belajar", desc: "Saran dan rekomendasi materi", enabled: false },
            ].map((item) => (
              <div key={item.label} className="flex items-center justify-between py-3">
                <div>
                  <p className="text-sm font-medium text-gray-900">{item.label}</p>
                  <p className="text-xs text-gray-500">{item.desc}</p>
                </div>
                <label className="relative inline-flex items-center cursor-pointer">
                  <input type="checkbox" defaultChecked={item.enabled} className="sr-only peer" />
                  <div className="w-9 h-5 bg-gray-200 peer-focus:outline-none peer-focus:ring-2 peer-focus:ring-aws-orange rounded-full peer peer-checked:after:translate-x-full rtl:peer-checked:after:-translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:start-[2px] after:bg-white after:border-gray-300 after:border after:rounded-full after:h-4 after:w-4 after:transition-all peer-checked:bg-aws-orange" />
                </label>
              </div>
            ))}
          </div>
        </div>
      )}

      {activeTab === "appearance" && (
        <div className="bg-white rounded-xl border border-gray-200 p-6 space-y-5">
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-2">Mode Tampilan</label>
            <div className="flex gap-3">
              {["Terang", "Gelap", "Sistem"].map((mode) => (
                <button key={mode} className="px-5 py-2.5 border border-gray-200 rounded-xl text-sm font-medium hover:border-aws-orange hover:text-aws-orange transition-colors">
                  {mode}
                </button>
              ))}
            </div>
          </div>
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-2">Bahasa</label>
            <select className="w-full px-4 py-2.5 border border-gray-200 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-aws-orange">
              <option>Indonesia</option>
              <option>English</option>
            </select>
          </div>
        </div>
      )}
    </div>
  );
}
