"use client";

import { useEffect, useState, useCallback } from "react";
import { Toast, type ToastType } from "@/components/shared/Toast";
import { cn, getAuthToken } from "@/lib/utils";
import {
  Database,
  Plus,
  RefreshCw,
  Loader2,
  Play,
  Square,
  Trash2,
  X,
  Terminal,
  Activity,
  Camera,
  RotateCcw,
} from "lucide-react";
import { LineChart, Line, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer } from "recharts";

interface RdsInstance {
  id: string;
  name: string;
  engine: string;
  instanceClass: string;
  storage: number;
  status: string;
  host: string;
  port: number;
  username: string;
  database: string;
  createdAt: string;
}

const ENGINE_OPTIONS = [
  { id: "mysql-8", name: "MySQL 8.0", port: 3306 },
  { id: "postgres-15", name: "PostgreSQL 15", port: 5432 },
  { id: "mariadb-10", name: "MariaDB 10.11", port: 3306 },
];

const CLASS_OPTIONS = [
  { id: "db.t2.micro", name: "db.t2.micro", cpu: 0.25, memory: 256 },
  { id: "db.t2.small", name: "db.t2.small", cpu: 0.5, memory: 512 },
  { id: "db.t2.medium", name: "db.t2.medium", cpu: 1, memory: 1024 },
];

const API_URL = process.env.NEXT_PUBLIC_API_URL || "http://localhost:3000";

async function apiFetch(path: string, options: RequestInit = {}): Promise<any> {
  const token = getAuthToken();
  const headers: Record<string, string> = { "Content-Type": "application/json" };
  if (token) headers["Authorization"] = `Bearer ${token}`;
  const res = await fetch(`${API_URL}/api${path}`, { ...options, headers, credentials: "include" });
  return res.json();
}

export default function RdsPage() {
  const [instances, setInstances] = useState<RdsInstance[]>([]);
  const [loading, setLoading] = useState(true);
  const [selected, setSelected] = useState<RdsInstance | null>(null);
  const [toast, setToast] = useState<{ message: string; type: ToastType } | null>(null);
  const [showCreate, setShowCreate] = useState(false);
  const [createData, setCreateData] = useState({ name: "", engine: "mysql-8", instanceClass: "db.t2.micro", storage: 20 });
  const [activeTab, setActiveTab] = useState<"detail" | "query" | "monitoring">("detail");
  const [query, setQuery] = useState("");
  const [queryResult, setQueryResult] = useState<any[] | null>(null);
  const [queryLoading, setQueryLoading] = useState(false);
  const [metricsHistory, setMetricsHistory] = useState<{ time: string; connections: number }[]>([]);
  const [metrics, setMetrics] = useState<any>(null);
  const [snapshots, setSnapshots] = useState<any[]>([]);
  const [showSnapshots, setShowSnapshots] = useState(false);
  const [mounted, setMounted] = useState(false);
  useEffect(() => { setMounted(true); }, []);

  const showNotif = useCallback((message: string, type: ToastType = "info") => setToast({ message, type }), []);

  const fetchInstances = useCallback(async () => {
    setLoading(true);
    try {
      const json = await apiFetch("/rds");
      if (json.success) setInstances(json.data.instances);
    } catch { showNotif("Gagal memuat instance RDS", "error"); }
    finally { setLoading(false); }
  }, [showNotif]);

  useEffect(() => { fetchInstances(); }, [fetchInstances]);

  useEffect(() => {
    if (!selected || activeTab !== "monitoring") return;
    const fetchMetrics = async () => {
      try {
        const json = await apiFetch(`/rds/${selected.id}/metrics`);
        if (json.success) {
          setMetrics(json.data.metrics);
          const now = new Date().toLocaleTimeString("id-ID");
          setMetricsHistory((prev) => {
            const next = [...prev, { time: now, connections: json.data.metrics.connections }];
            return next.slice(-20);
          });
        }
      } catch {}
    };
    fetchMetrics();
    const interval = setInterval(fetchMetrics, 5000);
    return () => clearInterval(interval);
  }, [selected, activeTab]);

  async function handleCreate() {
    const json = await apiFetch("/rds", {
      method: "POST",
      body: JSON.stringify(createData),
    });
    if (json.success) {
      showNotif("Instance RDS berhasil dibuat", "success");
      setShowCreate(false);
      setCreateData({ name: "", engine: "mysql-8", instanceClass: "db.t2.micro", storage: 20 });
      fetchInstances();
    } else {
      showNotif(json.message || "Gagal membuat instance", "error");
    }
  }

  async function handleAction(action: string) {
    if (!selected) return;
    const method = action === "terminate" ? "DELETE" : "POST";
    const url = action === "terminate" ? `/rds/${selected.id}` : `/rds/${selected.id}/${action}`;
    const json = await apiFetch(url, { method });
    if (json.success) {
      showNotif(`Instance ${action === "start" ? "dijalankan" : action === "stop" ? "dihentikan" : action === "terminate" ? "dihapus" : ""}`, "success");
      if (action === "terminate") setSelected(null);
      fetchInstances();
    } else {
      showNotif(json.message || "Gagal", "error");
    }
  }

  async function handleQuery() {
    if (!selected || !query.trim()) return;
    setQueryLoading(true);
    try {
      const json = await apiFetch(`/rds/${selected.id}/query`, {
        method: "POST",
        body: JSON.stringify({ query }),
      });
      if (json.success) {
        setQueryResult(json.data.results);
      } else {
        showNotif(json.message || "Gagal menjalankan query", "error");
      }
    } catch { showNotif("Gagal menjalankan query", "error"); }
    finally { setQueryLoading(false); }
  }

  async function handleSnapshot() {
    if (!selected) return;
    const json = await apiFetch(`/rds/${selected.id}/snapshot`, { method: "POST" });
    if (json.success) {
      showNotif("Snapshot berhasil dibuat", "success");
    } else {
      showNotif(json.message || "Gagal membuat snapshot", "error");
    }
  }

  function getEngineIcon(engine: string) {
    if (engine?.startsWith("postgres")) return "🐘";
    if (engine?.startsWith("mysql")) return "🐬";
    if (engine?.startsWith("mariadb")) return "🐬";
    return "🗄️";
  }

  function getStateBadge(state: string) {
    const styles: Record<string, string> = {
      RUNNING: "bg-green-100 text-green-700 border-green-200",
      STOPPED: "bg-gray-100 text-gray-600 border-gray-200",
      TERMINATED: "bg-red-100 text-red-700 border-red-200",
      PENDING: "bg-yellow-100 text-yellow-700 border-yellow-200",
    };
    return (
      <span className={cn("px-2.5 py-0.5 rounded-full text-xs font-medium border", styles[state] || "bg-gray-100 text-gray-600")}>
        {state}
      </span>
    );
  }

  return (
    <div className="min-h-screen bg-gray-50">
      {toast && <Toast message={toast.message} type={toast.type} onClose={() => setToast(null)} />}

      <header className="bg-white border-b border-gray-200 px-6 py-4">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-3">
            <Database className="w-6 h-6 text-aws-orange" />
            <h1 className="text-xl font-bold text-gray-900">RDS Dashboard</h1>
          </div>
          <button
            onClick={() => setShowCreate(true)}
            className="flex items-center gap-2 px-4 py-2 bg-aws-orange text-white rounded-lg hover:bg-aws-orange/90 transition-colors text-sm font-medium"
          >
            <Plus className="w-4 h-4" /> Buat Database
          </button>
        </div>
      </header>

      <div className="p-6 grid grid-cols-1 lg:grid-cols-3 gap-6">
        <div className="lg:col-span-1">
          <div className="flex items-center justify-between mb-4">
            <h2 className="text-lg font-semibold text-gray-900">Instances</h2>
            <button onClick={fetchInstances} className="p-2 rounded-lg hover:bg-gray-100 text-gray-500">
              <RefreshCw className="w-4 h-4" />
            </button>
          </div>
          <div className="bg-white rounded-xl border border-gray-200 overflow-hidden">
            {loading ? (
              <div className="flex items-center justify-center py-16">
                <Loader2 className="w-8 h-8 animate-spin text-gray-400" />
              </div>
            ) : instances.length === 0 ? (
              <div className="text-center py-16">
                <Database className="w-12 h-12 text-gray-300 mx-auto mb-3" />
                <p className="text-gray-500 font-medium">Belum ada instance</p>
              </div>
            ) : (
              <div className="divide-y divide-gray-100">
                {instances.map((inst) => (
                  <button
                    key={inst.id}
                    onClick={() => { setSelected(inst); setActiveTab("detail"); setQueryResult(null); setMetricsHistory([]); }}
                    className={cn("w-full text-left px-4 py-3 hover:bg-gray-50 transition-colors", selected?.id === inst.id && "bg-aws-orange/5")}
                  >
                    <div className="flex items-center gap-2">
                      <span className="text-lg">{getEngineIcon(inst.engine)}</span>
                      <div className="flex-1 min-w-0">
                        <p className="text-sm font-medium text-gray-900 truncate">{inst.name}</p>
                        <p className="text-xs text-gray-500">{inst.engine} · {inst.instanceClass}</p>
                      </div>
                      {getStateBadge(inst.status)}
                    </div>
                  </button>
                ))}
              </div>
            )}
          </div>
        </div>

        <div className="lg:col-span-2">
          {selected ? (
            <div>
              <div className="bg-white rounded-xl border border-gray-200">
                <div className="px-6 py-4 border-b border-gray-200 flex items-center justify-between">
                  <div className="flex items-center gap-3">
                    <span className="text-xl">{getEngineIcon(selected.engine)}</span>
                    <div>
                      <h3 className="font-semibold text-gray-900">{selected.name}</h3>
                      <p className="text-xs text-gray-500">{selected.engine} · {selected.instanceClass}</p>
                    </div>
                  </div>
                  <div className="flex items-center gap-1">
                    {selected.status === "STOPPED" && (
                      <button onClick={() => handleAction("start")} className="p-1.5 rounded hover:bg-green-100 text-green-600" title="Start"><Play className="w-3.5 h-3.5" /></button>
                    )}
                    {selected.status === "RUNNING" && (
                      <>
                        <button onClick={() => handleAction("stop")} className="p-1.5 rounded hover:bg-yellow-100 text-yellow-600" title="Stop"><Square className="w-3.5 h-3.5" /></button>
                        <button onClick={handleSnapshot} className="p-1.5 rounded hover:bg-blue-100 text-blue-600" title="Snapshot"><Camera className="w-3.5 h-3.5" /></button>
                      </>
                    )}
                    <button onClick={() => handleAction("terminate")} className="p-1.5 rounded hover:bg-red-100 text-red-600" title="Terminate"><Trash2 className="w-3.5 h-3.5" /></button>
                  </div>
                </div>

                <div className="border-b border-gray-200">
                  <div className="flex">
                    {[
                      { id: "detail", label: "Detail", icon: Database },
                      { id: "query", label: "SQL Query", icon: Terminal },
                      { id: "monitoring", label: "Monitoring", icon: Activity },
                    ].map((tab) => (
                      <button
                        key={tab.id}
                        onClick={() => setActiveTab(tab.id as typeof activeTab)}
                        className={cn(
                          "flex items-center gap-2 px-5 py-3 text-sm font-medium border-b-2 transition-colors",
                          activeTab === tab.id ? "border-aws-orange text-aws-orange" : "border-transparent text-gray-500 hover:text-gray-700"
                        )}
                      >
                        <tab.icon className="w-4 h-4" /> {tab.label}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="p-6">
                  {activeTab === "detail" && (
                    <div className="grid grid-cols-2 gap-6">
                      <dl className="space-y-3">
                        <div><dt className="text-xs text-gray-500">Instance ID</dt><dd className="text-sm font-mono">{selected.id}</dd></div>
                        <div><dt className="text-xs text-gray-500">Engine</dt><dd className="text-sm">{selected.engine}</dd></div>
                        <div><dt className="text-xs text-gray-500">Class</dt><dd className="text-sm">{selected.instanceClass}</dd></div>
                        <div><dt className="text-xs text-gray-500">Storage</dt><dd className="text-sm">{selected.storage} GB</dd></div>
                      </dl>
                      <dl className="space-y-3">
                        <div><dt className="text-xs text-gray-500">Host</dt><dd className="text-sm font-mono">{selected.host}</dd></div>
                        <div><dt className="text-xs text-gray-500">Port</dt><dd className="text-sm font-mono">{selected.port}</dd></div>
                        <div><dt className="text-xs text-gray-500">Username</dt><dd className="text-sm font-mono">{selected.username}</dd></div>
                        <div><dt className="text-xs text-gray-500">Database</dt><dd className="text-sm">{selected.database}</dd></div>
                      </dl>
                    </div>
                  )}

                  {activeTab === "query" && (
                    <div>
                      <textarea
                        value={query}
                        onChange={(e) => setQuery(e.target.value)}
                        placeholder="Contoh: SELECT * FROM information_schema.tables;"
                        className="w-full h-32 px-4 py-3 border border-gray-200 rounded-lg text-sm font-mono focus:outline-none focus:ring-2 focus:ring-aws-orange/20 focus:border-aws-orange"
                      />
                      <button
                        onClick={handleQuery}
                        disabled={queryLoading || !query.trim()}
                        className="mt-3 px-4 py-2 bg-aws-orange text-white rounded-lg hover:bg-aws-orange/90 disabled:opacity-50 text-sm"
                      >
                        {queryLoading ? "Menjalankan..." : "Run"}
                      </button>

                      {queryResult && (
                        <div className="mt-4 overflow-x-auto">
                          {Array.isArray(queryResult) && queryResult.length > 0 ? (
                            <table className="w-full text-sm border border-gray-200 rounded-lg">
                              <thead>
                                <tr className="bg-gray-50 border-b border-gray-200">
                                  {Object.keys(queryResult[0]).map((key) => (
                                    <th key={key} className="px-4 py-2 text-left text-xs font-medium text-gray-500 uppercase">{key}</th>
                                  ))}
                                </tr>
                              </thead>
                              <tbody>
                                {queryResult.map((row: any, i: number) => (
                                  <tr key={i} className="border-b border-gray-100">
                                    {Object.values(row).map((val: any, j: number) => (
                                      <td key={j} className="px-4 py-2 text-sm text-gray-700 font-mono">{String(val)}</td>
                                    ))}
                                  </tr>
                                ))}
                              </tbody>
                            </table>
                          ) : (
                            <p className="text-sm text-gray-500">{JSON.stringify(queryResult)}</p>
                          )}
                        </div>
                      )}
                    </div>
                  )}

                  {activeTab === "monitoring" && (
                    <div>
                      {metrics && (
                        <div className="grid grid-cols-3 gap-4 mb-4">
                          <div className="bg-gray-50 rounded-lg p-3 text-center">
                            <p className="text-2xl font-bold text-gray-900">{metrics.connections}</p>
                            <p className="text-xs text-gray-500">Koneksi</p>
                          </div>
                          <div className="bg-gray-50 rounded-lg p-3 text-center">
                            <p className="text-2xl font-bold text-gray-900">{metrics.cpuPercent}%</p>
                            <p className="text-xs text-gray-500">CPU</p>
                          </div>
                          <div className="bg-gray-50 rounded-lg p-3 text-center">
                            <p className="text-2xl font-bold text-gray-900">{metrics.memoryMb?.toFixed(0) ?? "0"} MB</p>
                            <p className="text-xs text-gray-500">Memory</p>
                          </div>
                        </div>
                      )}
                      <h4 className="text-sm font-medium text-gray-700 mb-3">Koneksi per Detik</h4>
                      <div className="h-48">
                        {mounted ? (
                          <ResponsiveContainer width="100%" height="100%">
                            <LineChart data={metricsHistory}>
                              <CartesianGrid strokeDasharray="3 3" stroke="#f0f0f0" />
                              <XAxis dataKey="time" tick={{ fontSize: 10 }} stroke="#9ca3af" />
                              <YAxis tick={{ fontSize: 10 }} stroke="#9ca3af" />
                              <Tooltip />
                              <Line type="monotone" dataKey="connections" stroke="#f97316" strokeWidth={2} dot={false} />
                            </LineChart>
                          </ResponsiveContainer>
                        ) : (
                          <div className="h-[300px] bg-gray-100 rounded animate-pulse" />
                        )}
                      </div>
                      {metricsHistory.length === 0 && (
                        <p className="text-center text-sm text-gray-400 py-8">Memuat data monitoring...</p>
                      )}
                    </div>
                  )}
                </div>
              </div>
            </div>
          ) : (
            <div className="flex items-center justify-center h-64">
              <div className="text-center">
                <Database className="w-16 h-16 text-gray-200 mx-auto mb-3" />
                <p className="text-gray-500">Pilih instance database untuk melihat detail</p>
              </div>
            </div>
          )}
        </div>
      </div>

      {showCreate && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40">
          <div className="bg-white rounded-xl w-full max-w-lg shadow-xl">
            <div className="flex items-center justify-between px-6 py-4 border-b border-gray-200">
              <h3 className="text-lg font-semibold">Buat Database Baru</h3>
              <button onClick={() => setShowCreate(false)} className="p-1 rounded hover:bg-gray-100"><X className="w-5 h-5" /></button>
            </div>
            <div className="px-6 py-4 space-y-4">
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">Nama Database</label>
                <input
                  type="text"
                  placeholder="my-database"
                  value={createData.name}
                  onChange={(e) => setCreateData({ ...createData, name: e.target.value })}
                  className="w-full px-4 py-2.5 border border-gray-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-aws-orange/20 focus:border-aws-orange"
                />
              </div>
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-2">Engine</label>
                <div className="grid grid-cols-3 gap-2">
                  {ENGINE_OPTIONS.map((eng) => (
                    <button
                      key={eng.id}
                      onClick={() => setCreateData({ ...createData, engine: eng.id })}
                      className={cn("px-3 py-3 text-sm rounded-lg border text-center", createData.engine === eng.id ? "border-aws-orange bg-aws-orange/5" : "border-gray-200 hover:border-gray-300")}
                    >
                      <span className="text-lg block mb-1">{eng.id.startsWith("postgres") ? "🐘" : "🐬"}</span>
                      <span className="font-medium">{eng.name}</span>
                    </button>
                  ))}
                </div>
              </div>
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-2">Instance Class</label>
                <div className="space-y-1">
                  {CLASS_OPTIONS.map((cls) => (
                    <button
                      key={cls.id}
                      onClick={() => setCreateData({ ...createData, instanceClass: cls.id })}
                      className={cn("w-full text-left px-4 py-2.5 text-sm rounded-lg border", createData.instanceClass === cls.id ? "border-aws-orange bg-aws-orange/5" : "border-gray-200 hover:border-gray-300")}
                    >
                      <span className="font-medium">{cls.name}</span>
                      <span className="text-gray-500 ml-2">{cls.cpu} vCPU · {cls.memory} MB</span>
                    </button>
                  ))}
                </div>
              </div>
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">Storage: {createData.storage} GB</label>
                <input
                  type="range"
                  min="20"
                  max="100"
                  step="10"
                  value={createData.storage}
                  onChange={(e) => setCreateData({ ...createData, storage: parseInt(e.target.value) })}
                  className="w-full"
                />
                <div className="flex justify-between text-xs text-gray-400">
                  <span>20 GB</span><span>100 GB</span>
                </div>
              </div>
            </div>
            <div className="px-6 py-4 border-t border-gray-200 flex justify-end gap-3">
              <button onClick={() => setShowCreate(false)} className="px-4 py-2 text-sm border border-gray-200 rounded-lg hover:bg-gray-50">Batal</button>
              <button onClick={handleCreate} disabled={!createData.name.trim()} className="px-4 py-2 text-sm bg-aws-orange text-white rounded-lg hover:bg-aws-orange/90 disabled:opacity-50">Buat</button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
