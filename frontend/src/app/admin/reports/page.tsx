"use client";

import { useState, useEffect, useCallback } from "react";
import { useAuthStore } from "@/stores/authStore";
import { Toast, ToastType } from "@/components/shared/Toast";
import { cn } from "@/lib/utils";
import {
  BarChart3, RefreshCw, AlertCircle, Download, Printer,
  FileSpreadsheet, Users, Clock, HelpCircle, FileText,
  TrendingUp,
} from "lucide-react";
import {
  BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer,
  LineChart, Line, PieChart, Pie, Cell, Legend,
} from "recharts";

const API_URL = process.env.NEXT_PUBLIC_API_URL || "http://localhost:3000";

const TABS = ["Progress", "Aktivitas", "Soal Sulit"] as const;
type TabType = typeof TABS[number];

const PIE_COLORS = ["#00A862", "#FF9900", "#9CA3AF"];

export default function AdminReports() {
  const { token } = useAuthStore();
  const [mounted, setMounted] = useState(false);
  const [toast, setToast] = useState<{ message: string; type: ToastType } | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [activeTab, setActiveTab] = useState<TabType>("Progress");
  const [selectedClass, setSelectedClass] = useState("");
  const [classes, setClasses] = useState<{ id: string; name: string }[]>([]);

  const [progressModuleData, setProgressModuleData] = useState<{ name: string; rate: number }[]>([]);
  const [progressPieData, setProgressPieData] = useState<{ name: string; value: number }[]>([]);
  const [studentProgress, setStudentProgress] = useState<{ name: string; completed: number; score: number }[]>([]);

  const [activityData, setActivityData] = useState<{ date: string; submissions: number }[]>([]);
  const [avgCompletionTime, setAvgCompletionTime] = useState("0");
  const [mostActiveStudents, setMostActiveStudents] = useState<string[]>([]);

  const [difficultAssignments, setDifficultAssignments] = useState<{ name: string; failureRate: number; submissions: number }[]>([]);
  const [frequentHintStudents, setFrequentHintStudents] = useState<{ name: string; hints: number }[]>([]);
  const [frequentPasteStudents, setFrequentPasteStudents] = useState<{ name: string; pastes: number }[]>([]);

  const fetchData = useCallback(async () => {
    try {
      setLoading(true);
      setError(null);

      const classQuery = selectedClass ? `?classId=${selectedClass}` : "";
      const res = await fetch(`${API_URL}/api/admin/reports${classQuery}`, {
        headers: { Authorization: `Bearer ${token}` },
      });
      if (!res.ok) throw new Error("Gagal memuat data laporan");

      const json = await res.json();
      const data = json.data ?? json;

      setProgressModuleData(data.progressModuleData ?? []);
      setProgressPieData(data.progressPieData ?? []);
      setStudentProgress(data.studentProgress ?? []);
      setActivityData(data.activityData ?? []);
      setAvgCompletionTime(data.avgCompletionTime ?? "0");
      setMostActiveStudents(data.mostActiveStudents ?? []);
      setDifficultAssignments(data.difficultAssignments ?? []);
      setFrequentHintStudents(data.frequentHintStudents ?? []);
      setFrequentPasteStudents(data.frequentPasteStudents ?? []);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Terjadi kesalahan");
    } finally {
      setLoading(false);
    }
  }, [token, selectedClass]);

  const fetchClasses = useCallback(async () => {
    try {
      const res = await fetch(`${API_URL}/api/admin/classes?select=id,name`, {
        headers: { Authorization: `Bearer ${token}` },
      });
      if (res.ok) {
        const json = await res.json();
        setClasses(json.data?.classes ?? json.data ?? json.classes ?? []);
      }
    } catch {}
  }, [token]);

  useEffect(() => { setMounted(true); }, []);
  useEffect(() => { fetchData(); fetchClasses(); }, [fetchData, fetchClasses]);

  const handleExportPDF = () => window.print();

  const handleExportExcel = async () => {
    try {
      const classQuery = selectedClass ? `?classId=${selectedClass}` : "";
      const res = await fetch(`${API_URL}/api/admin/reports/export${classQuery}`, {
        headers: { Authorization: `Bearer ${token}` },
      });
      if (!res.ok) throw new Error("Gagal export data");
      const blob = await res.blob();
      const url = window.URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = "laporan-simaws.xlsx";
      a.click();
      window.URL.revokeObjectURL(url);
      setToast({ message: "Laporan berhasil di-export", type: "success" });
    } catch {
      setToast({ message: "Gagal mengexport laporan. Coba lagi nanti.", type: "error" });
    }
  };

  const CustomTooltip = ({ active, payload, label }: any) => {
    if (active && payload && payload.length) {
      return (
        <div className="bg-white p-3 rounded-lg shadow-lg border border-gray-200 text-sm">
          <p className="font-medium text-gray-900">{label}</p>
          {payload.map((p: any, i: number) => (
            <p key={i} className="text-gray-600">{p.name}: <span className="font-medium">{p.value}{p.unit ?? ""}</span></p>
          ))}
        </div>
      );
    }
    return null;
  };

  return (
    <div className="space-y-6">
      {toast && <Toast message={toast.message} type={toast.type} onClose={() => setToast(null)} />}

      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-gray-900">Laporan & Analitik</h1>
          <p className="text-sm text-gray-500 mt-1">Analisis progress dan aktivitas pembelajaran</p>
        </div>
        <div className="flex items-center gap-2">
          <button
            onClick={handleExportPDF}
            className="flex items-center gap-2 px-4 py-2 border border-gray-300 rounded-lg hover:bg-gray-50 transition-colors text-sm"
            aria-label="Export PDF"
          >
            <Printer className="w-4 h-4" />
            PDF
          </button>
          <button
            onClick={handleExportExcel}
            className="flex items-center gap-2 px-4 py-2 border border-gray-300 rounded-lg hover:bg-gray-50 transition-colors text-sm"
            aria-label="Export Excel"
          >
            <Download className="w-4 h-4" />
            Excel
          </button>
        </div>
      </div>

      <div className="flex flex-col sm:flex-row items-start sm:items-center gap-4">
        <select
          value={selectedClass}
          onChange={(e) => setSelectedClass(e.target.value)}
          className="px-3 py-2 border border-gray-300 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-aws-orange"
          aria-label="Filter kelas"
        >
          <option value="">Semua Kelas</option>
          {classes.map((c) => (
            <option key={c.id} value={c.id}>{c.name}</option>
          ))}
        </select>
        <div className="flex items-center gap-1 bg-gray-100 p-1 rounded-lg">
          {TABS.map((tab) => (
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
              {tab}
            </button>
          ))}
        </div>
      </div>

      {loading ? (
        <div className="space-y-6">
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            <div className="bg-white rounded-xl border border-gray-200 p-5 h-72">
              <div className="h-full bg-gray-100 rounded animate-pulse" />
            </div>
            <div className="bg-white rounded-xl border border-gray-200 p-5 h-72">
              <div className="h-full bg-gray-100 rounded animate-pulse" />
            </div>
          </div>
        </div>
      ) : error ? (
        <div className="flex flex-col items-center justify-center py-16 bg-white rounded-xl border border-gray-200">
          <AlertCircle className="w-12 h-12 text-red-400 mb-3" />
          <p className="text-gray-500 mb-4">{error}</p>
          <button onClick={fetchData} className="flex items-center gap-2 px-4 py-2 bg-aws-orange text-white rounded-lg hover:bg-aws-orange-dark transition-colors text-sm">
            <RefreshCw className="w-4 h-4" />
            Muat Ulang
          </button>
        </div>
      ) : (
        <>
          {activeTab === "Progress" && (
            <div className="space-y-6">
              <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
                <div className="bg-white rounded-xl border border-gray-200 p-5">
                  <h2 className="text-lg font-semibold text-gray-900 mb-4">Completion Rate per Modul</h2>
                  {progressModuleData.length > 0 ? (
                    mounted ? (
                    <ResponsiveContainer width="100%" height={300}>
                      <BarChart data={progressModuleData} margin={{ top: 5, right: 20, bottom: 5, left: 0 }}>
                        <CartesianGrid strokeDasharray="3 3" stroke="#f0f0f0" />
                        <XAxis dataKey="name" tick={{ fontSize: 11 }} stroke="#9CA3AF" />
                        <YAxis domain={[0, 100]} tick={{ fontSize: 12 }} stroke="#9CA3AF" unit="%" />
                        <Tooltip content={<CustomTooltip />} />
                        <Bar dataKey="rate" fill="#FF9900" radius={[4, 4, 0, 0]} maxBarSize={40} name="Rate" />
                      </BarChart>
                    </ResponsiveContainer>
                    ) : (
                      <div className="h-[300px] bg-gray-100 rounded animate-pulse" />
                    )
                  ) : (
                    <div className="flex flex-col items-center justify-center h-[300px] text-gray-400">
                      <BarChart3 className="w-10 h-10 mb-2" />
                      <p className="text-sm">Belum ada data</p>
                    </div>
                  )}
                </div>

                <div className="bg-white rounded-xl border border-gray-200 p-5">
                  <h2 className="text-lg font-semibold text-gray-900 mb-4">Distribusi Progress</h2>
                  {progressPieData.length > 0 ? (
                    mounted ? (
                    <ResponsiveContainer width="100%" height={300}>
                      <PieChart>
                        <Pie
                          data={progressPieData}
                          cx="50%"
                          cy="50%"
                          innerRadius={60}
                          outerRadius={100}
                          paddingAngle={3}
                          dataKey="value"
                        >
                          {progressPieData.map((_, index) => (
                            <Cell key={`cell-${index}`} fill={PIE_COLORS[index % PIE_COLORS.length]} />
                          ))}
                        </Pie>
                        <Tooltip content={<CustomTooltip />} />
                        <Legend
                          formatter={(value) => <span className="text-sm text-gray-700">{value}</span>}
                        />
                      </PieChart>
                    </ResponsiveContainer>
                    ) : (
                      <div className="h-[300px] bg-gray-100 rounded animate-pulse" />
                    )
                  ) : (
                    <div className="flex flex-col items-center justify-center h-[300px] text-gray-400">
                      <BarChart3 className="w-10 h-10 mb-2" />
                      <p className="text-sm">Belum ada data</p>
                    </div>
                  )}
                </div>
              </div>

              <div className="bg-white rounded-xl border border-gray-200 p-5">
                <h2 className="text-lg font-semibold text-gray-900 mb-4">Progress per Siswa</h2>
                {studentProgress.length > 0 ? (
                  <div className="overflow-x-auto">
                    <table className="w-full" role="table">
                      <thead>
                        <tr className="border-b border-gray-100 bg-gray-50">
                          <th className="text-left px-4 py-3 text-xs font-semibold text-gray-500 uppercase tracking-wider">Nama</th>
                          <th className="text-left px-4 py-3 text-xs font-semibold text-gray-500 uppercase tracking-wider">Modul Selesai</th>
                          <th className="text-left px-4 py-3 text-xs font-semibold text-gray-500 uppercase tracking-wider">Rata-rata Nilai</th>
                          <th className="text-left px-4 py-3 text-xs font-semibold text-gray-500 uppercase tracking-wider">Progress</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-gray-50">
                        {studentProgress.map((s, i) => (
                          <tr key={i} className="hover:bg-gray-50 transition-colors">
                            <td className="px-4 py-3 text-sm font-medium text-gray-900">{s.name}</td>
                            <td className="px-4 py-3 text-sm text-gray-600">{s.completed} modul</td>
                            <td className="px-4 py-3 text-sm font-medium">{s.score}</td>
                            <td className="px-4 py-3">
                              <div className="w-full h-2 bg-gray-100 rounded-full overflow-hidden">
                                <div
                                  className={cn(
                                    "h-full rounded-full",
                                    s.score >= 80 ? "bg-aws-green" : s.score >= 60 ? "bg-aws-orange" : "bg-aws-red"
                                  )}
                                  style={{ width: `${s.score}%` }}
                                />
                              </div>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                ) : (
                  <div className="flex flex-col items-center justify-center py-8 text-gray-400">
                    <Users className="w-8 h-8 mb-2" />
                    <p className="text-sm">Belum ada data siswa</p>
                  </div>
                )}
              </div>
            </div>
          )}

          {activeTab === "Aktivitas" && (
            <div className="space-y-6">
              <div className="bg-white rounded-xl border border-gray-200 p-5">
                <h2 className="text-lg font-semibold text-gray-900 mb-4">Aktivitas Pengumpulan</h2>
                {activityData.length > 0 ? (
                  mounted ? (
                  <ResponsiveContainer width="100%" height={300}>
                    <LineChart data={activityData} margin={{ top: 5, right: 20, bottom: 5, left: 0 }}>
                      <CartesianGrid strokeDasharray="3 3" stroke="#f0f0f0" />
                      <XAxis dataKey="date" tick={{ fontSize: 12 }} stroke="#9CA3AF" />
                      <YAxis tick={{ fontSize: 12 }} stroke="#9CA3AF" />
                      <Tooltip content={<CustomTooltip />} />
                      <Line type="monotone" dataKey="submissions" stroke="#FF9900" strokeWidth={2} dot={{ fill: "#FF9900", r: 4 }} name="Pengumpulan" />
                    </LineChart>
                  </ResponsiveContainer>
                  ) : (
                    <div className="h-[300px] bg-gray-100 rounded animate-pulse" />
                  )
                ) : (
                  <div className="flex flex-col items-center justify-center h-[300px] text-gray-400">
                    <BarChart3 className="w-10 h-10 mb-2" />
                    <p className="text-sm">Belum ada data aktivitas</p>
                  </div>
                )}
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                <div className="bg-white rounded-xl border border-gray-200 p-5">
                  <h2 className="text-lg font-semibold text-gray-900 mb-4 flex items-center gap-2">
                    <Clock className="w-5 h-5 text-aws-blue" />
                    Rata-rata Waktu Penyelesaian
                  </h2>
                  <p className="text-4xl font-bold text-aws-blue">{avgCompletionTime} <span className="text-lg font-normal text-gray-400">menit</span></p>
                  <p className="text-sm text-gray-500 mt-2">Per tugas</p>
                </div>

                <div className="bg-white rounded-xl border border-gray-200 p-5">
                  <h2 className="text-lg font-semibold text-gray-900 mb-4 flex items-center gap-2">
                    <TrendingUp className="w-5 h-5 text-aws-green" />
                    Siswa Paling Aktif
                  </h2>
                  {mostActiveStudents.length > 0 ? (
                    <div className="space-y-3">
                      {mostActiveStudents.map((name, i) => (
                        <div key={i} className="flex items-center gap-3">
                          <span className="w-6 h-6 bg-aws-green/10 text-aws-green rounded-full flex items-center justify-center text-xs font-bold">
                            {i + 1}
                          </span>
                          <span className="text-sm text-gray-900">{name}</span>
                        </div>
                      ))}
                    </div>
                  ) : (
                    <p className="text-sm text-gray-400 italic">Belum ada data</p>
                  )}
                </div>
              </div>
            </div>
          )}

          {activeTab === "Soal Sulit" && (
            <div className="space-y-6">
              <div className="bg-white rounded-xl border border-gray-200 p-5">
                <h2 className="text-lg font-semibold text-gray-900 mb-4">Tugas dengan Failure Rate Tertinggi</h2>
                {difficultAssignments.length > 0 ? (
                  <div className="overflow-x-auto">
                    <table className="w-full" role="table">
                      <thead>
                        <tr className="border-b border-gray-100 bg-gray-50">
                          <th className="text-left px-4 py-3 text-xs font-semibold text-gray-500 uppercase tracking-wider">Tugas</th>
                          <th className="text-left px-4 py-3 text-xs font-semibold text-gray-500 uppercase tracking-wider">Failure Rate</th>
                          <th className="text-left px-4 py-3 text-xs font-semibold text-gray-500 uppercase tracking-wider">Total Pengumpulan</th>
                          <th className="text-left px-4 py-3 text-xs font-semibold text-gray-500 uppercase tracking-wider">Indikasi</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-gray-50">
                        {difficultAssignments.map((a, i) => (
                          <tr key={i} className="hover:bg-gray-50 transition-colors">
                            <td className="px-4 py-3 text-sm font-medium text-gray-900">{a.name}</td>
                            <td className="px-4 py-3">
                              <div className="flex items-center gap-2">
                                <div className="w-full max-w-[100px] h-2 bg-gray-100 rounded-full overflow-hidden">
                                  <div
                                    className={cn(
                                      "h-full rounded-full",
                                      a.failureRate >= 50 ? "bg-aws-red" : a.failureRate >= 30 ? "bg-aws-orange" : "bg-aws-green"
                                    )}
                                    style={{ width: `${a.failureRate}%` }}
                                  />
                                </div>
                                <span className="text-sm font-medium">{a.failureRate}%</span>
                              </div>
                            </td>
                            <td className="px-4 py-3 text-sm text-gray-600">{a.submissions}</td>
                            <td className="px-4 py-3">
                              {a.failureRate >= 50 ? (
                                <span className="px-2 py-0.5 bg-red-50 text-aws-red rounded-full text-xs font-medium">
                                  Perlu Perhatian
                                </span>
                              ) : a.failureRate >= 30 ? (
                                <span className="px-2 py-0.5 bg-yellow-50 text-yellow-700 rounded-full text-xs font-medium">
                                  Cukup Sulit
                                </span>
                              ) : (
                                <span className="px-2 py-0.5 bg-green-50 text-aws-green rounded-full text-xs font-medium">
                                  Normal
                                </span>
                              )}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                ) : (
                  <div className="flex flex-col items-center justify-center py-8 text-gray-400">
                    <FileText className="w-8 h-8 mb-2" />
                    <p className="text-sm">Belum ada data tugas</p>
                  </div>
                )}
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                <div className="bg-white rounded-xl border border-gray-200 p-5">
                  <h2 className="text-lg font-semibold text-gray-900 mb-4 flex items-center gap-2">
                    <HelpCircle className="w-5 h-5 text-aws-orange" />
                    Siswa Sering Minta Hint
                  </h2>
                  {frequentHintStudents.length > 0 ? (
                    <div className="space-y-3">
                      {frequentHintStudents.map((s, i) => (
                        <div key={i} className="flex items-center justify-between py-2 border-b border-gray-50 last:border-0">
                          <div className="flex items-center gap-2">
                            <div className="w-8 h-8 bg-orange-50 rounded-full flex items-center justify-center text-aws-orange text-xs font-medium">
                              {s.name.charAt(0)}
                            </div>
                            <span className="text-sm text-gray-900">{s.name}</span>
                          </div>
                          <span className="text-sm font-medium text-aws-orange">{s.hints}x hint</span>
                        </div>
                      ))}
                    </div>
                  ) : (
                    <p className="text-sm text-gray-400 italic text-center py-4">Belum ada data</p>
                  )}
                </div>

                <div className="bg-white rounded-xl border border-gray-200 p-5">
                  <h2 className="text-lg font-semibold text-gray-900 mb-4 flex items-center gap-2">
                    <FileText className="w-5 h-5 text-aws-purple" />
                    Siswa Sering Copy-Paste
                  </h2>
                  <p className="text-xs text-gray-400 mb-4">Indikasi siswa membutuhkan bantuan tambahan</p>
                  {frequentPasteStudents.length > 0 ? (
                    <div className="space-y-3">
                      {frequentPasteStudents.map((s, i) => (
                        <div key={i} className="flex items-center justify-between py-2 border-b border-gray-50 last:border-0">
                          <div className="flex items-center gap-2">
                            <div className="w-8 h-8 bg-purple-50 rounded-full flex items-center justify-center text-aws-purple text-xs font-medium">
                              {s.name.charAt(0)}
                            </div>
                            <span className="text-sm text-gray-900">{s.name}</span>
                          </div>
                          <span className="text-sm font-medium text-aws-purple">{s.pastes}x paste</span>
                        </div>
                      ))}
                    </div>
                  ) : (
                    <p className="text-sm text-gray-400 italic text-center py-4">Belum ada data</p>
                  )}
                </div>
              </div>
            </div>
          )}
        </>
      )}
    </div>
  );
}
