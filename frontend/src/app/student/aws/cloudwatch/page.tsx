"use client";

import { useEffect, useState, useCallback } from "react";
import { Toast, type ToastType } from "@/components/shared/Toast";
import { cn, getAuthToken } from "@/lib/utils";
import {
  BarChart3,
  Plus,
  RefreshCw,
  Loader2,
  Trash2,
  X,
  Bell,
  FileText,
  Activity,
  AlertTriangle,
  CheckCircle,
  Search,
} from "lucide-react";

const API_URL = process.env.NEXT_PUBLIC_API_URL || "http://localhost:3000";

async function apiFetch(path: string, options: RequestInit = {}): Promise<any> {
  const token = getAuthToken();
  const headers: Record<string, string> = { "Content-Type": "application/json" };
  if (token) headers["Authorization"] = `Bearer ${token}`;
  const res = await fetch(`${API_URL}/api${path}`, { ...options, headers, credentials: "include" });
  return res.json();
}

export default function CloudWatchPage() {
  const [activeTab, setActiveTab] = useState<"dashboard" | "metrics" | "alarms" | "logs">("dashboard");
  const [toast, setToast] = useState<{ message: string; type: ToastType } | null>(null);
  const [loading, setLoading] = useState(true);
  const [dashboard, setDashboard] = useState<any>(null);

  const [metricForm, setMetricForm] = useState({ namespace: "SIMAWS/App", metricName: "", value: "", unit: "Count" });
  const [metricData, setMetricData] = useState<any[]>([]);

  const [alarms, setAlarms] = useState<any[]>([]);
  const [showAlarmForm, setShowAlarmForm] = useState(false);
  const [alarmForm, setAlarmForm] = useState({ name: "", metricName: "", namespace: "SIMAWS/App", threshold: "", operator: "GreaterThanThreshold" });

  const [logGroups, setLogGroups] = useState<any[]>([]);
  const [showLogForm, setShowLogForm] = useState(false);
  const [logGroupName, setLogGroupName] = useState("");
  const [logQuery, setLogQuery] = useState({ groupName: "", filterPattern: "", startTime: "", endTime: "" });
  const [logResults, setLogResults] = useState<any[]>([]);

  const showNotif = useCallback((message: string, type: ToastType = "info") => setToast({ message, type }), []);

  async function loadDashboard() {
    setLoading(true);
    try {
      const json = await apiFetch("/cloudwatch/dashboard");
      if (json.success) setDashboard(json.data.dashboard);
    } catch { showNotif("Gagal memuat dashboard", "error"); }
    finally { setLoading(false); }
  }

  async function loadAlarms() {
    try {
      const json = await apiFetch("/cloudwatch/alarms");
      if (json.success) setAlarms(json.data.alarms);
    } catch {}
  }

  async function loadLogGroups() {
    try {
      const json = await apiFetch("/cloudwatch/log-groups");
      if (json.success) setLogGroups(json.data.logGroups);
    } catch {}
  }

  async function loadMetricData() {
    if (!metricForm.metricName || !metricForm.namespace) return;
    try {
      const params = new URLSearchParams({ namespace: metricForm.namespace, metricName: metricForm.metricName, period: "1m", stat: "average" });
      const json = await apiFetch(`/cloudwatch/metrics?${params}`);
      if (json.success) setMetricData(json.data.metricData);
    } catch {}
  }

  useEffect(() => {
    loadDashboard();
    loadAlarms();
    loadLogGroups();
  }, []);

  async function handlePutMetric() {
    if (!metricForm.metricName || !metricForm.value) return;
    const json = await apiFetch("/cloudwatch/metrics", {
      method: "POST",
      body: JSON.stringify({
        namespace: metricForm.namespace,
        metricName: metricForm.metricName,
        value: parseFloat(metricForm.value),
        unit: metricForm.unit,
      }),
    });
    if (json.success) {
      showNotif("Metric berhasil disimpan", "success");
      setMetricForm({ ...metricForm, value: "" });
      loadDashboard();
    } else {
      showNotif(json.message || "Gagal", "error");
    }
  }

  async function handleCreateAlarm() {
    const json = await apiFetch("/cloudwatch/alarms", {
      method: "POST",
      body: JSON.stringify({
        name: alarmForm.name,
        metricName: alarmForm.metricName,
        namespace: alarmForm.namespace,
        threshold: parseFloat(alarmForm.threshold),
        operator: alarmForm.operator,
      }),
    });
    if (json.success) {
      showNotif("Alarm berhasil dibuat", "success");
      setShowAlarmForm(false);
      setAlarmForm({ name: "", metricName: "", namespace: "SIMAWS/App", threshold: "", operator: "GreaterThanThreshold" });
      loadAlarms();
    } else {
      showNotif(json.message || "Gagal", "error");
    }
  }

  async function handleDeleteAlarm(id: string) {
    const json = await apiFetch(`/cloudwatch/alarms/${id}`, { method: "DELETE" });
    if (json.success) {
      showNotif("Alarm berhasil dihapus", "success");
      loadAlarms();
    }
  }

  async function handleCreateLogGroup() {
    const json = await apiFetch("/cloudwatch/log-groups", {
      method: "POST",
      body: JSON.stringify({ logGroupName }),
    });
    if (json.success) {
      showNotif("Log group berhasil dibuat", "success");
      setShowLogForm(false);
      setLogGroupName("");
      loadLogGroups();
    } else {
      showNotif(json.message || "Gagal", "error");
    }
  }

  async function handleQueryLogs() {
    if (!logQuery.groupName) return;
    try {
      const params = new URLSearchParams();
      if (logQuery.filterPattern) params.set("filterPattern", logQuery.filterPattern);
      if (logQuery.startTime) params.set("startTime", new Date(logQuery.startTime).getTime().toString());
      if (logQuery.endTime) params.set("endTime", new Date(logQuery.endTime).getTime().toString());
      const json = await apiFetch(`/cloudwatch/log-groups/${encodeURIComponent(logQuery.groupName)}/query?${params}`);
      if (json.success) setLogResults(json.data.events);
    } catch { showNotif("Gagal query logs", "error"); }
  }

  function alarmStateIcon(state: string) {
    if (state === "ALARM") return <AlertTriangle className="w-4 h-4 text-red-500" />;
    if (state === "OK") return <CheckCircle className="w-4 h-4 text-green-500" />;
    return <Activity className="w-4 h-4 text-gray-400" />;
  }

  return (
    <div className="min-h-screen bg-gray-50">
      {toast && <Toast message={toast.message} type={toast.type} onClose={() => setToast(null)} />}

      <header className="bg-white border-b border-gray-200 px-6 py-4">
        <div className="flex items-center gap-3">
          <BarChart3 className="w-6 h-6 text-aws-orange" />
          <h1 className="text-xl font-bold text-gray-900">CloudWatch Dashboard</h1>
        </div>
      </header>

      <div className="border-b border-gray-200 bg-white px-6">
        <div className="flex">
          {[
            { id: "dashboard", label: "Dashboard", icon: BarChart3 },
            { id: "metrics", label: "Metrics", icon: Activity },
            { id: "alarms", label: "Alarms", icon: Bell },
            { id: "logs", label: "Logs", icon: FileText },
          ].map((tab) => (
            <button
              key={tab.id}
              onClick={() => setActiveTab(tab.id as typeof activeTab)}
              className={cn("flex items-center gap-2 px-5 py-3 text-sm font-medium border-b-2 transition-colors", activeTab === tab.id ? "border-aws-orange text-aws-orange" : "border-transparent text-gray-500 hover:text-gray-700")}
            >
              <tab.icon className="w-4 h-4" /> {tab.label}
            </button>
          ))}
        </div>
      </div>

      <div className="p-6">
        {activeTab === "dashboard" && (
          <div>
            <div className="flex items-center justify-between mb-4">
              <h2 className="text-lg font-semibold text-gray-900">Ringkasan</h2>
              <button onClick={loadDashboard} className="p-2 rounded-lg hover:bg-gray-100 text-gray-500">
                <RefreshCw className="w-4 h-4" />
              </button>
            </div>

            {loading ? (
              <div className="flex items-center justify-center py-16"><Loader2 className="w-8 h-8 animate-spin text-gray-400" /></div>
            ) : dashboard ? (
              <div className="grid grid-cols-3 gap-4 mb-6">
                <div className="bg-white rounded-xl p-4 border border-gray-200">
                  <p className="text-2xl font-bold text-gray-900">{dashboard.totalMetrics}</p>
                  <p className="text-sm text-gray-500">Total Metrics</p>
                </div>
                <div className="bg-white rounded-xl p-4 border border-gray-200">
                  <p className="text-2xl font-bold text-gray-900">{dashboard.totalAlarms}</p>
                  <p className="text-sm text-gray-500">Total Alarms</p>
                  <div className="flex gap-2 mt-1">
                    <span className="text-xs text-green-600">OK: {dashboard.alarmStates?.OK || 0}</span>
                    <span className="text-xs text-red-600">ALARM: {dashboard.alarmStates?.ALARM || 0}</span>
                  </div>
                </div>
                <div className="bg-white rounded-xl p-4 border border-gray-200">
                  <p className="text-2xl font-bold text-gray-900">{dashboard.totalLogGroups}</p>
                  <p className="text-sm text-gray-500">Log Groups</p>
                </div>
              </div>
            ) : null}

            {dashboard?.metrics && Object.keys(dashboard.metrics).length > 0 && (
              <div className="bg-white rounded-xl border border-gray-200 p-4">
                <h3 className="text-sm font-semibold text-gray-900 mb-3">Metric Terkini</h3>
                <div className="space-y-2">
                  {Object.entries(dashboard.metrics).map(([key, val]: any) => (
                    <div key={key} className="flex items-center justify-between text-sm py-1">
                      <span className="text-gray-600 font-mono text-xs">{key}</span>
                      <span className="font-medium">{val.latestValue} {val.unit}</span>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        )}

        {activeTab === "metrics" && (
          <div>
            <div className="bg-white rounded-xl border border-gray-200 p-4 mb-4">
              <h3 className="text-sm font-semibold text-gray-900 mb-4">Kirim Metric</h3>
              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs text-gray-500 mb-1">Namespace</label>
                  <input
                    type="text" value={metricForm.namespace}
                    onChange={(e) => setMetricForm({ ...metricForm, namespace: e.target.value })}
                    className="w-full px-3 py-2 border border-gray-200 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-aws-orange/20"
                  />
                </div>
                <div>
                  <label className="block text-xs text-gray-500 mb-1">Metric Name</label>
                  <input
                    type="text" placeholder="CPUUtilization"
                    value={metricForm.metricName}
                    onChange={(e) => setMetricForm({ ...metricForm, metricName: e.target.value })}
                    className="w-full px-3 py-2 border border-gray-200 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-aws-orange/20"
                  />
                </div>
                <div>
                  <label className="block text-xs text-gray-500 mb-1">Value</label>
                  <input
                    type="number" step="0.01" placeholder="42.5"
                    value={metricForm.value}
                    onChange={(e) => setMetricForm({ ...metricForm, value: e.target.value })}
                    className="w-full px-3 py-2 border border-gray-200 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-aws-orange/20"
                  />
                </div>
                <div>
                  <label className="block text-xs text-gray-500 mb-1">Unit</label>
                  <select
                    value={metricForm.unit}
                    onChange={(e) => setMetricForm({ ...metricForm, unit: e.target.value })}
                    className="w-full px-3 py-2 border border-gray-200 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-aws-orange/20"
                  >
                    {["Count", "Percent", "Seconds", "Bytes", "Bytes/Second", "Megabytes"].map((u) => (
                      <option key={u} value={u}>{u}</option>
                    ))}
                  </select>
                </div>
              </div>
              <div className="flex gap-2 mt-4">
                <button onClick={handlePutMetric} className="px-4 py-2 bg-aws-orange text-white rounded-lg hover:bg-aws-orange/90 text-sm">Kirim</button>
                <button onClick={loadMetricData} className="px-4 py-2 border border-gray-200 rounded-lg hover:bg-gray-50 text-sm">Lihat Data</button>
              </div>
            </div>

            {metricData.length > 0 && (
              <div className="bg-white rounded-xl border border-gray-200 p-4">
                <h3 className="text-sm font-semibold text-gray-900 mb-3">Data Metric</h3>
                <div className="space-y-1">
                  {metricData.map((dp: any, i: number) => (
                    <div key={i} className="flex items-center justify-between text-sm py-1 border-b border-gray-50">
                      <span className="text-gray-500 text-xs">{new Date(dp.timestamp).toLocaleString("id-ID")}</span>
                      <span className="font-mono font-medium">{dp.value}</span>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        )}

        {activeTab === "alarms" && (
          <div>
            <div className="flex items-center justify-between mb-4">
              <h2 className="text-lg font-semibold text-gray-900">Alarms</h2>
              <button onClick={() => setShowAlarmForm(true)} className="flex items-center gap-2 px-4 py-2 bg-aws-orange text-white rounded-lg hover:bg-aws-orange/90 text-sm">
                <Plus className="w-4 h-4" /> Buat Alarm
              </button>
            </div>

            <div className="bg-white rounded-xl border border-gray-200 overflow-hidden">
              {alarms.length === 0 ? (
                <div className="text-center py-12 text-gray-400">Belum ada alarm</div>
              ) : (
                <table className="w-full">
                  <thead>
                    <tr className="border-b border-gray-200 text-left text-xs text-gray-500 uppercase bg-gray-50">
                      <th className="px-4 py-3 font-medium">Nama</th>
                      <th className="px-4 py-3 font-medium">Metric</th>
                      <th className="px-4 py-3 font-medium">Threshold</th>
                      <th className="px-4 py-3 font-medium">State</th>
                      <th className="px-4 py-3 font-medium">Aksi</th>
                    </tr>
                  </thead>
                  <tbody>
                    {alarms.map((alarm: any) => (
                      <tr key={alarm.id} className="border-b border-gray-100">
                        <td className="px-4 py-3 text-sm font-medium">{alarm.name}</td>
                        <td className="px-4 py-3 text-sm text-gray-500">{alarm.namespace}/{alarm.metricName}</td>
                        <td className="px-4 py-3 text-sm font-mono">{alarm.operator === "GreaterThanThreshold" ? ">" : "<"} {alarm.threshold}</td>
                        <td className="px-4 py-3">
                          <span className={cn("flex items-center gap-1 text-sm font-medium", alarm.state === "ALARM" ? "text-red-600" : alarm.state === "OK" ? "text-green-600" : "text-gray-400")}>
                            {alarmStateIcon(alarm.state)} {alarm.state}
                          </span>
                        </td>
                        <td className="px-4 py-3">
                          <button onClick={() => handleDeleteAlarm(alarm.id)} className="p-1 rounded hover:bg-red-100 text-red-500">
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}
            </div>
          </div>
        )}

        {activeTab === "logs" && (
          <div>
            <div className="flex items-center justify-between mb-4">
              <h2 className="text-lg font-semibold text-gray-900">Log Groups</h2>
              <button onClick={() => setShowLogForm(true)} className="flex items-center gap-2 px-4 py-2 bg-aws-orange text-white rounded-lg hover:bg-aws-orange/90 text-sm">
                <Plus className="w-4 h-4" /> Buat Log Group
              </button>
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
              <div className="lg:col-span-1">
                <div className="bg-white rounded-xl border border-gray-200">
                  {logGroups.length === 0 ? (
                    <div className="text-center py-8 text-sm text-gray-400">Belum ada log group</div>
                  ) : (
                    <div className="divide-y divide-gray-100">
                      {logGroups.map((lg: any, i: number) => (
                        <button
                          key={i}
                          onClick={() => setLogQuery({ ...logQuery, groupName: lg.logGroupName })}
                          className={cn("w-full text-left px-4 py-3 hover:bg-gray-50", logQuery.groupName === lg.logGroupName && "bg-aws-orange/5")}
                        >
                          <p className="text-sm font-medium text-gray-900">{lg.logGroupName}</p>
                          <p className="text-xs text-gray-500">{lg.streams?.length || 0} streams</p>
                        </button>
                      ))}
                    </div>
                  )}
                </div>
              </div>

              <div className="lg:col-span-2">
                <div className="bg-white rounded-xl border border-gray-200 p-4">
                  <h3 className="text-sm font-semibold text-gray-900 mb-4">Log Insights</h3>
                  <div className="grid grid-cols-3 gap-3 mb-3">
                    <div className="col-span-3">
                      <label className="block text-xs text-gray-500 mb-1">Log Group</label>
                      <input type="text" value={logQuery.groupName} readOnly className="w-full px-3 py-2 border border-gray-200 rounded-lg text-sm bg-gray-50" />
                    </div>
                    <div>
                      <label className="block text-xs text-gray-500 mb-1">Filter Pattern</label>
                      <input type="text" placeholder="ERROR" value={logQuery.filterPattern} onChange={(e) => setLogQuery({ ...logQuery, filterPattern: e.target.value })} className="w-full px-3 py-2 border border-gray-200 rounded-lg text-sm" />
                    </div>
                    <div>
                      <label className="block text-xs text-gray-500 mb-1">Start Time</label>
                      <input type="datetime-local" value={logQuery.startTime} onChange={(e) => setLogQuery({ ...logQuery, startTime: e.target.value })} className="w-full px-3 py-2 border border-gray-200 rounded-lg text-sm" />
                    </div>
                    <div>
                      <label className="block text-xs text-gray-500 mb-1">End Time</label>
                      <input type="datetime-local" value={logQuery.endTime} onChange={(e) => setLogQuery({ ...logQuery, endTime: e.target.value })} className="w-full px-3 py-2 border border-gray-200 rounded-lg text-sm" />
                    </div>
                  </div>
                  <button onClick={handleQueryLogs} className="flex items-center gap-2 px-4 py-2 bg-aws-orange text-white rounded-lg hover:bg-aws-orange/90 text-sm">
                    <Search className="w-4 h-4" /> Cari Logs
                  </button>

                  {logResults.length > 0 && (
                    <div className="mt-4 space-y-2 max-h-96 overflow-y-auto">
                      {logResults.map((evt: any, i: number) => (
                        <div key={i} className="bg-gray-50 rounded-lg p-3">
                          <div className="text-xs text-gray-500 mb-1">{new Date(evt.timestamp).toLocaleString("id-ID")} — {evt.logStreamName}</div>
                          <pre className="text-xs font-mono text-gray-700 whitespace-pre-wrap">{evt.message}</pre>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </div>
            </div>
          </div>
        )}
      </div>

      {showAlarmForm && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40">
          <div className="bg-white rounded-xl w-full max-w-md shadow-xl">
            <div className="flex items-center justify-between px-6 py-4 border-b border-gray-200">
              <h3 className="text-lg font-semibold">Buat Alarm</h3>
              <button onClick={() => setShowAlarmForm(false)} className="p-1 rounded hover:bg-gray-100"><X className="w-5 h-5" /></button>
            </div>
            <div className="px-6 py-4 space-y-4">
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">Nama Alarm</label>
                <input type="text" value={alarmForm.name} onChange={(e) => setAlarmForm({ ...alarmForm, name: e.target.value })} className="w-full px-4 py-2.5 border border-gray-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-aws-orange/20" />
              </div>
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">Metric Name</label>
                <input type="text" value={alarmForm.metricName} onChange={(e) => setAlarmForm({ ...alarmForm, metricName: e.target.value })} className="w-full px-4 py-2.5 border border-gray-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-aws-orange/20" />
              </div>
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">Threshold</label>
                <input type="number" step="0.1" value={alarmForm.threshold} onChange={(e) => setAlarmForm({ ...alarmForm, threshold: e.target.value })} className="w-full px-4 py-2.5 border border-gray-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-aws-orange/20" />
              </div>
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">Operator</label>
                <select value={alarmForm.operator} onChange={(e) => setAlarmForm({ ...alarmForm, operator: e.target.value })} className="w-full px-4 py-2.5 border border-gray-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-aws-orange/20">
                  <option value="GreaterThanThreshold">&gt; Threshold</option>
                  <option value="LessThanThreshold">&lt; Threshold</option>
                  <option value="GreaterThanOrEqualToThreshold">&gt;= Threshold</option>
                  <option value="LessThanOrEqualToThreshold">&lt;= Threshold</option>
                </select>
              </div>
            </div>
            <div className="px-6 py-4 border-t border-gray-200 flex justify-end gap-3">
              <button onClick={() => setShowAlarmForm(false)} className="px-4 py-2 text-sm border border-gray-200 rounded-lg hover:bg-gray-50">Batal</button>
              <button onClick={handleCreateAlarm} disabled={!alarmForm.name || !alarmForm.metricName || !alarmForm.threshold} className="px-4 py-2 text-sm bg-aws-orange text-white rounded-lg hover:bg-aws-orange/90 disabled:opacity-50">Buat Alarm</button>
            </div>
          </div>
        </div>
      )}

      {showLogForm && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40">
          <div className="bg-white rounded-xl w-full max-w-md shadow-xl">
            <div className="flex items-center justify-between px-6 py-4 border-b border-gray-200">
              <h3 className="text-lg font-semibold">Buat Log Group</h3>
              <button onClick={() => setShowLogForm(false)} className="p-1 rounded hover:bg-gray-100"><X className="w-5 h-5" /></button>
            </div>
            <div className="px-6 py-4">
              <label className="block text-sm font-medium text-gray-700 mb-1">Log Group Name</label>
              <input type="text" placeholder="/aws/lambda/my-function" value={logGroupName} onChange={(e) => setLogGroupName(e.target.value)} className="w-full px-4 py-2.5 border border-gray-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-aws-orange/20" />
            </div>
            <div className="px-6 py-4 border-t border-gray-200 flex justify-end gap-3">
              <button onClick={() => setShowLogForm(false)} className="px-4 py-2 text-sm border border-gray-200 rounded-lg hover:bg-gray-50">Batal</button>
              <button onClick={handleCreateLogGroup} disabled={!logGroupName.trim()} className="px-4 py-2 text-sm bg-aws-orange text-white rounded-lg hover:bg-aws-orange/90 disabled:opacity-50">Buat</button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
