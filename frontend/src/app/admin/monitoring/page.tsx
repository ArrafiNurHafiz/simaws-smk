"use client";

import { useState, useEffect, useCallback } from "react";
import { useAuthStore } from "@/stores/authStore";
import { Toast, ToastType } from "@/components/shared/Toast";
import { cn } from "@/lib/utils";
import {
  Radio, Search, X, RefreshCw, Send, AlertCircle,
  Terminal, Server, Database, Code, Activity, Wifi,
  Clock, UserX, Eye, ChevronRight, Zap,
} from "lucide-react";

const API_URL = process.env.NEXT_PUBLIC_API_URL || "http://localhost:3000";

interface MonitoredStudent {
  id: string;
  name: string;
  className: string;
  status: "ONLINE" | "IDLE" | "OFFLINE";
  currentActivity: string;
  ec2Instances: number;
  s3Storage: string;
  pasteAttempts: number;
  recentCommands: string[];
}

interface ResourceDetail {
  id: string;
  type: "EC2" | "S3" | "LAMBDA";
  name: string;
  status: string;
}

const normalizeStudent = (s: any): MonitoredStudent => ({
  id: s.id ?? "",
  name: s.name ?? s.user?.name ?? "-",
  className: s.className ?? s.class?.name ?? s._class?.name ?? "-",
  status: s.status ?? "OFFLINE",
  currentActivity: s.currentActivity ?? "Tidak ada aktivitas",
  ec2Instances: s.ec2Instances ?? s.ec2Count ?? 0,
  s3Storage: s.s3Storage ?? s.s3Usage ?? "0 GB",
  pasteAttempts: s.pasteAttempts ?? 0,
  recentCommands: s.recentCommands ?? s.commands ?? [],
});

const STATUS_DOT: Record<string, string> = {
  ONLINE: "bg-aws-green",
  IDLE: "bg-yellow-400",
  OFFLINE: "bg-gray-300",
};

const STATUS_LABEL: Record<string, string> = {
  ONLINE: "Online",
  IDLE: "Idle",
  OFFLINE: "Offline",
};

export default function AdminMonitoring() {
  const { token } = useAuthStore();
  const [toast, setToast] = useState<{ message: string; type: ToastType } | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [students, setStudents] = useState<MonitoredStudent[]>([]);
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState<string>("ALL");
  const [selectedStudent, setSelectedStudent] = useState<MonitoredStudent | null>(null);
  const [showNotifyModal, setShowNotifyModal] = useState(false);
  const [notifyMessage, setNotifyMessage] = useState("");
  const [notifyTarget, setNotifyTarget] = useState<"single" | "all">("single");
  const [resources, setResources] = useState<ResourceDetail[]>([]);

  const fetchStudents = useCallback(async () => {
    try {
      setLoading(true);
      setError(null);
      const res = await fetch(`${API_URL}/api/admin/monitoring`, {
        headers: { Authorization: `Bearer ${token}` },
      });
      if (!res.ok) throw new Error("Gagal memuat data monitoring");
      const json = await res.json();
      const data = json.data?.students ?? json.data ?? json.students ?? [];
      setStudents((Array.isArray(data) ? data : []).map(normalizeStudent));
    } catch (e) {
      setError(e instanceof Error ? e.message : "Terjadi kesalahan");
    } finally {
      setLoading(false);
    }
  }, [token]);

  useEffect(() => {
    fetchStudents();
    const interval = setInterval(fetchStudents, 5000);
    return () => clearInterval(interval);
  }, [fetchStudents]);

  const fetchStudentResources = async (studentId: string) => {
    try {
      const res = await fetch(`${API_URL}/api/admin/monitoring/${studentId}/resources`, {
        headers: { Authorization: `Bearer ${token}` },
      });
      if (res.ok) {
        const json = await res.json();
        setResources(json.data ?? json.resources ?? []);
        return;
      }
    } catch {}
  };

  const handleForceTerminate = async (resourceId: string) => {
    try {
      const res = await fetch(`${API_URL}/api/admin/monitoring/resources/${resourceId}/terminate`, {
        method: "POST",
        headers: { Authorization: `Bearer ${token}` },
      });
      if (!res.ok) throw new Error("Gagal terminate resource");
      setResources((prev) => prev.filter((r) => r.id !== resourceId));
      setToast({ message: "Resource berhasil di-terminate", type: "success" });
    } catch (e) {
      setToast({ message: e instanceof Error ? e.message : "Gagal terminate resource", type: "error" });
    }
  };

  const handleSendNotification = async () => {
    if (!notifyMessage.trim()) return;
    try {
      const res = await fetch(`${API_URL}/api/admin/monitoring/notify`, {
        method: "POST",
        headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
        body: JSON.stringify({
          message: notifyMessage,
          studentId: notifyTarget === "single" ? selectedStudent?.id : null,
          broadcast: notifyTarget === "all",
        }),
      });
      if (!res.ok) throw new Error("Gagal mengirim notifikasi");
      setToast({ message: "Notifikasi berhasil dikirim", type: "success" });
      setShowNotifyModal(false);
      setNotifyMessage("");
    } catch (e) {
      setToast({ message: e instanceof Error ? e.message : "Gagal mengirim notifikasi", type: "error" });
    }
  };

  const filteredStudents = students.filter((s) => {
    if (statusFilter !== "ALL" && s.status !== statusFilter) return false;
    if (search) {
      const q = search.toLowerCase();
      if (!s.name.toLowerCase().includes(q) && !s.className.toLowerCase().includes(q)) return false;
    }
    return true;
  });

  const openDetail = (s: MonitoredStudent) => {
    setSelectedStudent(s);
    setResources([]);
    fetchStudentResources(s.id);
  };

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setSelectedStudent(null);
        setShowNotifyModal(false);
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
          <h1 className="text-2xl font-bold text-gray-900">Monitoring</h1>
          <p className="text-sm text-gray-500 mt-1">Pantau aktivitas siswa secara real-time</p>
        </div>
        <button
          onClick={() => {
            setNotifyTarget("all");
            setNotifyMessage("");
            setShowNotifyModal(true);
          }}
          className="flex items-center gap-2 px-4 py-2 bg-aws-orange text-white rounded-lg hover:bg-aws-orange-dark transition-colors text-sm"
          aria-label="Kirim notifikasi ke semua"
        >
          <Send className="w-4 h-4" />
          Kirim Notifikasi
        </button>
      </div>

      <div className="flex flex-col sm:flex-row items-start sm:items-center gap-4">
        <div className="relative w-full sm:w-64">
          <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-gray-400" />
          <input
            type="text"
            placeholder="Cari siswa..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="w-full pl-9 pr-4 py-2 bg-white border border-gray-300 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-aws-orange focus:border-transparent"
            aria-label="Cari siswa"
          />
        </div>
        <div className="flex items-center gap-1 bg-gray-100 p-1 rounded-lg">
          {["ALL", "ONLINE", "IDLE", "OFFLINE"].map((f) => (
            <button
              key={f}
              onClick={() => setStatusFilter(f)}
              className={cn(
                "px-3 py-1.5 rounded-md text-sm font-medium transition-colors",
                statusFilter === f
                  ? "bg-white text-gray-900 shadow-sm"
                  : "text-gray-500 hover:text-gray-700"
              )}
              aria-pressed={statusFilter === f}
            >
              {f === "ALL" ? "Semua" : STATUS_LABEL[f]}
            </button>
          ))}
        </div>
      </div>

      {loading ? (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {[...Array(6)].map((_, i) => (
            <div key={i} className="bg-white rounded-xl border border-gray-200 p-5">
              <div className="flex items-center gap-3 mb-4">
                <div className="w-10 h-10 bg-gray-200 rounded-full animate-pulse" />
                <div className="space-y-2 flex-1">
                  <div className="h-4 w-24 bg-gray-200 rounded animate-pulse" />
                  <div className="h-3 w-16 bg-gray-100 rounded animate-pulse" />
                </div>
              </div>
              <div className="h-3 w-48 bg-gray-100 rounded animate-pulse mb-3" />
              <div className="h-2 w-full bg-gray-100 rounded animate-pulse" />
            </div>
          ))}
        </div>
      ) : error ? (
        <div className="flex flex-col items-center justify-center py-16 bg-white rounded-xl border border-gray-200">
          <AlertCircle className="w-12 h-12 text-red-400 mb-3" />
          <p className="text-gray-500 mb-4">{error}</p>
          <button onClick={fetchStudents} className="flex items-center gap-2 px-4 py-2 bg-aws-orange text-white rounded-lg hover:bg-aws-orange-dark transition-colors text-sm">
            <RefreshCw className="w-4 h-4" />
            Muat Ulang
          </button>
        </div>
      ) : filteredStudents.length === 0 ? (
        <div className="flex flex-col items-center justify-center py-16 bg-white rounded-xl border border-gray-200">
          <UserX className="w-12 h-12 text-gray-300 mb-3" />
          <p className="text-gray-500 font-medium">Tidak ada siswa ditemukan</p>
          <p className="text-sm text-gray-400 mt-1">
            {search ? "Tidak ada hasil untuk pencarian ini" : "Belum ada siswa yang online"}
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {filteredStudents.map((s) => (
            <div
              key={s.id}
              className={cn(
                "bg-white rounded-xl border shadow-sm hover:shadow-md transition-all cursor-pointer",
                s.status === "ONLINE" ? "border-aws-green/30" : s.status === "IDLE" ? "border-yellow-200" : "border-gray-200"
              )}
              onClick={() => openDetail(s)}
              onKeyDown={(e) => { if (e.key === "Enter") openDetail(s); }}
              tabIndex={0}
              role="button"
              aria-label={`Detail ${s.name}`}
            >
              <div className="p-5">
                <div className="flex items-start justify-between mb-3">
                  <div className="flex items-center gap-3">
                    <div className="relative">
                      <div className="w-10 h-10 bg-aws-dark rounded-full flex items-center justify-center text-white text-sm font-medium">
                        {s.name?.charAt(0) ?? "?"}
                      </div>
                      <div className={cn("absolute -bottom-0.5 -right-0.5 w-3.5 h-3.5 border-2 border-white rounded-full", STATUS_DOT[s.status])} />
                    </div>
                    <div>
                      <p className="font-medium text-gray-900">{s.name}</p>
                      <p className="text-xs text-gray-400">{s.className}</p>
                    </div>
                  </div>
                  <span className={cn(
                    "px-2 py-0.5 rounded-full text-xs font-medium",
                    s.status === "ONLINE" ? "bg-green-50 text-aws-green" :
                    s.status === "IDLE" ? "bg-yellow-50 text-yellow-700" :
                    "bg-gray-100 text-gray-500"
                  )}>
                    {STATUS_LABEL[s.status]}
                  </span>
                </div>

                <p className="text-sm text-gray-600 mb-3 truncate">
                  {s.currentActivity}
                </p>

                <div className="flex items-center gap-4 text-xs text-gray-400">
                  <span className="flex items-center gap-1">
                    <Server className="w-3.5 h-3.5" />
                    {s.ec2Instances} EC2
                  </span>
                  <span className="flex items-center gap-1">
                    <Database className="w-3.5 h-3.5" />
                    {s.s3Storage}
                  </span>
                  {s.pasteAttempts > 0 && (
                    <span className="flex items-center gap-1 text-aws-orange">
                      <Activity className="w-3.5 h-3.5" />
                      {s.pasteAttempts}x paste
                    </span>
                  )}
                </div>
              </div>
              <div className="border-t border-gray-100 px-5 py-2.5">
                <span className="text-xs text-aws-blue flex items-center gap-1">
                  <Eye className="w-3.5 h-3.5" />
                  Lihat Detail
                  <ChevronRight className="w-3.5 h-3.5 ml-auto" />
                </span>
              </div>
            </div>
          ))}
        </div>
      )}

      {selectedStudent && (
        <div className="fixed inset-0 z-50 flex items-start justify-center pt-10 pb-10 overflow-y-auto" role="dialog" aria-modal="true" aria-label={`Detail ${selectedStudent.name}`}>
          <div className="fixed inset-0 bg-black/40" onClick={() => setSelectedStudent(null)} />
          <div className="relative bg-white rounded-xl shadow-xl border border-gray-200 p-6 w-full max-w-3xl mx-4">
            <div className="flex items-center justify-between mb-6">
              <div className="flex items-center gap-3">
                <div className="relative">
                  <div className="w-12 h-12 bg-aws-dark rounded-full flex items-center justify-center text-white font-medium">
                    {selectedStudent.name?.charAt(0) ?? "?"}
                  </div>
                  <div className={cn("absolute -bottom-0.5 -right-0.5 w-3.5 h-3.5 border-2 border-white rounded-full", STATUS_DOT[selectedStudent.status])} />
                </div>
                <div>
                  <h2 className="text-lg font-semibold text-gray-900">{selectedStudent.name}</h2>
                  <p className="text-sm text-gray-500">{selectedStudent.className}</p>
                </div>
              </div>
              <div className="flex items-center gap-2">
                <button
                  onClick={() => { setNotifyTarget("single"); setNotifyMessage(""); setShowNotifyModal(true); }}
                  className="flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium border border-gray-300 rounded-lg hover:bg-gray-50 transition-colors"
                  aria-label="Kirim notifikasi"
                >
                  <Send className="w-3.5 h-3.5" />
                  Kirim Notif
                </button>
                <button onClick={() => setSelectedStudent(null)} className="p-1 text-gray-400 hover:text-gray-600" aria-label="Tutup">
                  <X className="w-5 h-5" />
                </button>
              </div>
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
              <div className="space-y-4">
                <div className="bg-gray-50 rounded-xl border border-gray-200 p-4">
                  <h3 className="text-sm font-semibold text-gray-700 mb-3 flex items-center gap-2">
                    <Terminal className="w-4 h-4" />
                    Terminal Aktif
                  </h3>
                  <div className="bg-aws-dark rounded-lg p-3 font-mono text-xs text-green-400 h-40 overflow-y-auto">
                    {selectedStudent.recentCommands.length > 0 ? (
                      selectedStudent.recentCommands.map((cmd, i) => (
                        <div key={i} className="mb-1">
                          <span className="text-aws-green">$ </span>{cmd}
                        </div>
                      ))
                    ) : (
                      <div className="text-gray-500 italic">Tidak ada perintah</div>
                    )}
                  </div>
                </div>

                <div className="bg-gray-50 rounded-xl border border-gray-200 p-4">
                  <h3 className="text-sm font-semibold text-gray-700 mb-3 flex items-center gap-2">
                    <Activity className="w-4 h-4" />
                    Recent Commands (Last 20)
                  </h3>
                  <div className="space-y-1 max-h-32 overflow-y-auto">
                    {selectedStudent.recentCommands.map((cmd, i) => (
                      <div key={i} className="text-xs text-gray-600 font-mono px-2 py-1 bg-white rounded">
                        {cmd}
                      </div>
                    ))}
                    {selectedStudent.recentCommands.length === 0 && (
                      <p className="text-sm text-gray-400 italic">Belum ada perintah</p>
                    )}
                  </div>
                </div>

                {selectedStudent.pasteAttempts > 0 && (
                  <div className="bg-orange-50 border border-orange-200 rounded-xl p-4">
                    <div className="flex items-start gap-2">
                      <Zap className="w-5 h-5 text-aws-orange flex-shrink-0 mt-0.5" />
                      <div>
                        <p className="text-sm font-medium text-orange-800">Paste Attempts: {selectedStudent.pasteAttempts}x</p>
                        <p className="text-xs text-orange-600 mt-1">Siswa mungkin membutuhkan bantuan tambahan</p>
                      </div>
                    </div>
                  </div>
                )}
              </div>

              <div className="space-y-4">
                <div className="bg-gray-50 rounded-xl border border-gray-200 p-4">
                  <h3 className="text-sm font-semibold text-gray-700 mb-3 flex items-center gap-2">
                    <Server className="w-4 h-4" />
                    Resource
                  </h3>
                  <div className="space-y-2">
                    {resources.length > 0 ? (
                      resources.map((r) => (
                        <div key={r.id} className="flex items-center justify-between bg-white rounded-lg px-3 py-2 border border-gray-100">
                          <div className="flex items-center gap-2">
                            {r.type === "EC2" && <Server className="w-4 h-4 text-aws-blue" />}
                            {r.type === "S3" && <Database className="w-4 h-4 text-aws-green" />}
                            {r.type === "LAMBDA" && <Code className="w-4 h-4 text-aws-purple" />}
                            <div>
                              <p className="text-sm text-gray-900">{r.name}</p>
                              <p className="text-xs text-gray-400">{r.type} - {r.status}</p>
                            </div>
                          </div>
                          <button
                            onClick={(e) => { e.stopPropagation(); handleForceTerminate(r.id); }}
                            className="px-2 py-1 text-xs font-medium text-aws-red border border-red-200 rounded hover:bg-red-50 transition-colors"
                            aria-label={`Terminate ${r.name}`}
                          >
                            Terminate
                          </button>
                        </div>
                      ))
                    ) : (
                      <p className="text-sm text-gray-400 italic text-center py-4">Tidak ada resource</p>
                    )}
                  </div>
                </div>

                <div className="bg-gray-50 rounded-xl border border-gray-200 p-4">
                  <h3 className="text-sm font-semibold text-gray-700 mb-3 flex items-center gap-2">
                    <Wifi className="w-4 h-4" />
                    Status
                  </h3>
                  <div className="space-y-3">
                    <div className="flex items-center justify-between">
                      <span className="text-sm text-gray-600">Status</span>
                      <span className={cn(
                        "px-2 py-0.5 rounded-full text-xs font-medium",
                        selectedStudent.status === "ONLINE" ? "bg-green-50 text-aws-green" :
                        selectedStudent.status === "IDLE" ? "bg-yellow-50 text-yellow-700" :
                        "bg-gray-100 text-gray-500"
                      )}>
                        {STATUS_LABEL[selectedStudent.status]}
                      </span>
                    </div>
                    <div className="flex items-center justify-between">
                      <span className="text-sm text-gray-600">EC2 Instances</span>
                      <span className="text-sm font-medium text-gray-900">{selectedStudent.ec2Instances}</span>
                    </div>
                    <div className="flex items-center justify-between">
                      <span className="text-sm text-gray-600">S3 Storage</span>
                      <span className="text-sm font-medium text-gray-900">{selectedStudent.s3Storage}</span>
                    </div>
                    <div className="flex items-center justify-between">
                      <span className="text-sm text-gray-600">Paste Attempts</span>
                      <span className="text-sm font-medium text-aws-orange">{selectedStudent.pasteAttempts}</span>
                    </div>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      {showNotifyModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center" role="dialog" aria-modal="true" aria-label="Kirim notifikasi">
          <div className="fixed inset-0 bg-black/40" onClick={() => setShowNotifyModal(false)} />
          <div className="relative bg-white rounded-xl shadow-xl border border-gray-200 p-6 w-full max-w-md mx-4">
            <div className="flex items-center justify-between mb-5">
              <h2 className="text-lg font-semibold text-gray-900">Kirim Notifikasi</h2>
              <button onClick={() => setShowNotifyModal(false)} className="p-1 text-gray-400 hover:text-gray-600" aria-label="Tutup">
                <X className="w-5 h-5" />
              </button>
            </div>
            <div className="space-y-4">
              {selectedStudent && (
                <div className="flex items-center gap-2 text-sm text-gray-600">
                  <span>Target:</span>
                  <span className="font-medium text-gray-900">{selectedStudent.name}</span>
                </div>
              )}
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">Pesan</label>
                <textarea
                  value={notifyMessage}
                  onChange={(e) => setNotifyMessage(e.target.value)}
                  className="w-full px-3 py-2 border border-gray-300 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-aws-orange"
                  rows={4}
                  placeholder="Tulis pesan notifikasi..."
                  aria-label="Pesan notifikasi"
                />
              </div>
            </div>
            <div className="flex justify-end gap-3 mt-6">
              <button onClick={() => setShowNotifyModal(false)} className="px-4 py-2 text-sm text-gray-700 border border-gray-300 rounded-lg hover:bg-gray-50 transition-colors">
                Batal
              </button>
              <button
                onClick={handleSendNotification}
                disabled={!notifyMessage.trim()}
                className="px-4 py-2 text-sm text-white bg-aws-orange rounded-lg hover:bg-aws-orange-dark transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
              >
                Kirim
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
