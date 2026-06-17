"use client";

import { useEffect, useState, useCallback } from "react";
import { Toast, type ToastType } from "@/components/shared/Toast";
import { cn, getAuthToken } from "@/lib/utils";
import {
  Code2,
  Plus,
  RefreshCw,
  Loader2,
  Trash2,
  X,
  Play,
  FileText,
  Activity,
  Save,
  Upload,
} from "lucide-react";

interface LambdaFn {
  id: string;
  name: string;
  runtime: string;
  handler: string;
  functionArn: string;
  functionName: string;
  totalInvocations: number;
  status: string;
  createdAt: string;
}

const RUNTIME_OPTIONS = [
  { id: "nodejs18.x", name: "Node.js 18.x" },
  { id: "python3.11", name: "Python 3.11" },
];

const DEFAULT_CODE: Record<string, string> = {
  "nodejs18.x": `exports.handler = async (event) => {
  return {
    statusCode: 200,
    body: JSON.stringify({ message: "Hello from Lambda!" })
  };
};`,
  "python3.11": `import json

def lambda_handler(event, context):
    return {
        'statusCode': 200,
        'body': json.dumps({'message': 'Hello from Lambda!'})
    }`,
};

const API_URL = process.env.NEXT_PUBLIC_API_URL || "http://localhost:3000";

async function apiFetch(path: string, options: RequestInit = {}): Promise<any> {
  const token = getAuthToken();
  const headers: Record<string, string> = { "Content-Type": "application/json" };
  if (token) headers["Authorization"] = `Bearer ${token}`;
  const res = await fetch(`${API_URL}/api${path}`, { ...options, headers, credentials: "include" });
  return res.json();
}

export default function LambdaPage() {
  const [functions, setFunctions] = useState<LambdaFn[]>([]);
  const [loading, setLoading] = useState(true);
  const [selected, setSelected] = useState<LambdaFn | null>(null);
  const [toast, setToast] = useState<{ message: string; type: ToastType } | null>(null);
  const [showCreate, setShowCreate] = useState(false);
  const [createData, setCreateData] = useState({ name: "", runtime: "nodejs18.x", code: DEFAULT_CODE["nodejs18.x"], handler: "", envVars: "{}" });
  const [activeTab, setActiveTab] = useState<"detail" | "code" | "invoke" | "logs">("detail");
  const [code, setCode] = useState("");
  const [invokePayload, setInvokePayload] = useState("{}");
  const [invokeResult, setInvokeResult] = useState<any>(null);
  const [logs, setLogs] = useState<any[]>([]);
  const [metrics, setMetrics] = useState<any>(null);
  const [loadingDetail, setLoadingDetail] = useState(false);
  const [loadingCode, setLoadingCode] = useState(false);
  const [invokeLoading, setInvokeLoading] = useState(false);

  const showNotif = useCallback((message: string, type: ToastType = "info") => setToast({ message, type }), []);

  const fetchFunctions = useCallback(async () => {
    setLoading(true);
    try {
      const json = await apiFetch("/lambda");
      if (json.success) setFunctions(json.data.functions);
    } catch { showNotif("Gagal memuat Lambda functions", "error"); }
    finally { setLoading(false); }
  }, [showNotif]);

  useEffect(() => { fetchFunctions(); }, [fetchFunctions]);

  async function handleCreate() {
    let envVarsObj: Record<string, string> = {};
    try { envVarsObj = JSON.parse(createData.envVars); } catch {}
    const json = await apiFetch("/lambda", {
      method: "POST",
      body: JSON.stringify({
        name: createData.name,
        runtime: createData.runtime,
        code: createData.code,
        handler: createData.handler || undefined,
        envVars: envVarsObj,
      }),
    });
    if (json.success) {
      showNotif("Lambda function berhasil dibuat", "success");
      setShowCreate(false);
      fetchFunctions();
    } else {
      showNotif(json.message || "Gagal membuat function", "error");
    }
  }

  async function selectFunction(fn: LambdaFn) {
    setSelected(fn);
    setActiveTab("detail");
    setInvokeResult(null);
    setLogs([]);
    setLoadingDetail(true);
    try {
      const json = await apiFetch(`/lambda/${fn.id}`);
      if (json.success) {
        setCode(json.data.function.code || "");
        setMetrics(json.data.function.metrics);
      }
    } catch {}
    setLoadingDetail(false);
  }

  async function handleUpdateCode() {
    if (!selected) return;
    setLoadingCode(true);
    const json = await apiFetch(`/lambda/${selected.id}/code`, {
      method: "PUT",
      body: JSON.stringify({ code }),
    });
    if (json.success) {
      showNotif("Code berhasil diperbarui", "success");
    } else {
      showNotif(json.message || "Gagal update code", "error");
    }
    setLoadingCode(false);
  }

  async function handleInvoke() {
    if (!selected) return;
    setInvokeLoading(true);
    let payload: any = {};
    try { payload = JSON.parse(invokePayload); } catch { payload = { raw: invokePayload }; }
    const json = await apiFetch(`/lambda/${selected.id}/invoke`, {
      method: "POST",
      body: JSON.stringify({ payload }),
    });
    if (json.success) {
      setInvokeResult(json.data?.result);
    } else {
      showNotif(json.message || "Gagal invoke function", "error");
    }
    setInvokeLoading(false);
  }

  async function handlePublishVersion() {
    if (!selected) return;
    const json = await apiFetch(`/lambda/${selected.id}/versions`, { method: "POST" });
    if (json.success) {
      showNotif("Version berhasil dipublikasikan", "success");
    } else {
      showNotif(json.message || "Gagal publish version", "error");
    }
  }

  async function loadLogs() {
    if (!selected) return;
    try {
      const json = await apiFetch(`/lambda/${selected.id}/logs`);
      if (json.success) {
        setLogs(json.data.logs);
      }
    } catch {}
  }

  async function loadMetrics() {
    if (!selected) return;
    try {
      const json = await apiFetch(`/lambda/${selected.id}/metrics`);
      if (json.success) setMetrics(json.data.metrics);
    } catch {}
  }

  useEffect(() => {
    if (selected && activeTab === "logs") loadLogs();
    if (selected && activeTab === "detail") loadMetrics();
  }, [selected, activeTab]);

  function getRuntimeBadge(runtime: string) {
    const colors: Record<string, string> = {
      "nodejs18.x": "bg-green-100 text-green-700",
      "python3.11": "bg-blue-100 text-blue-700",
    };
    return <span className={cn("px-2 py-0.5 rounded text-xs font-medium", colors[runtime] || "bg-gray-100")}>{runtime}</span>;
  }

  return (
    <div className="min-h-screen bg-gray-50">
      {toast && <Toast message={toast.message} type={toast.type} onClose={() => setToast(null)} />}

      <header className="bg-white border-b border-gray-200 px-6 py-4">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-3">
            <Code2 className="w-6 h-6 text-aws-orange" />
            <h1 className="text-xl font-bold text-gray-900">Lambda Dashboard</h1>
          </div>
          <button
            onClick={() => setShowCreate(true)}
            className="flex items-center gap-2 px-4 py-2 bg-aws-orange text-white rounded-lg hover:bg-aws-orange/90 transition-colors text-sm font-medium"
          >
            <Plus className="w-4 h-4" /> Buat Function
          </button>
        </div>
      </header>

      <div className="p-6 grid grid-cols-1 lg:grid-cols-3 gap-6">
        <div className="lg:col-span-1">
          <div className="flex items-center justify-between mb-4">
            <h2 className="text-lg font-semibold text-gray-900">Functions</h2>
            <button onClick={fetchFunctions} className="p-2 rounded-lg hover:bg-gray-100 text-gray-500">
              <RefreshCw className="w-4 h-4" />
            </button>
          </div>
          <div className="bg-white rounded-xl border border-gray-200 overflow-hidden">
            {loading ? (
              <div className="flex items-center justify-center py-16"><Loader2 className="w-8 h-8 animate-spin text-gray-400" /></div>
            ) : functions.length === 0 ? (
              <div className="text-center py-16">
                <Code2 className="w-12 h-12 text-gray-300 mx-auto mb-3" />
                <p className="text-gray-500 font-medium">Belum ada function</p>
              </div>
            ) : (
              <div className="divide-y divide-gray-100">
                {functions.map((fn) => (
                  <button
                    key={fn.id}
                    onClick={() => selectFunction(fn)}
                    className={cn("w-full text-left px-4 py-3 hover:bg-gray-50 transition-colors", selected?.id === fn.id && "bg-aws-orange/5")}
                  >
                    <div className="flex items-center gap-2">
                      <Code2 className="w-4 h-4 text-gray-400" />
                      <div className="flex-1 min-w-0">
                        <p className="text-sm font-medium text-gray-900 truncate">{fn.name}</p>
                        <p className="text-xs text-gray-500">{fn.totalInvocations} invocations</p>
                      </div>
                      {getRuntimeBadge(fn.runtime)}
                    </div>
                  </button>
                ))}
              </div>
            )}
          </div>
        </div>

        <div className="lg:col-span-2">
          {selected ? (
            <div className="bg-white rounded-xl border border-gray-200">
              <div className="px-6 py-4 border-b border-gray-200 flex items-center justify-between">
                <div className="flex items-center gap-3">
                  <Code2 className="w-5 h-5 text-gray-400" />
                  <div>
                    <h3 className="font-semibold text-gray-900">{selected.name}</h3>
                    <p className="text-xs text-gray-500">{selected.functionName}</p>
                  </div>
                  {getRuntimeBadge(selected.runtime)}
                </div>
                <div className="flex items-center gap-2">
                  <button onClick={handlePublishVersion} className="px-3 py-1.5 text-xs border border-gray-200 rounded-lg hover:bg-gray-50">
                    Publish Version
                  </button>
                  <button
                    onClick={async () => { const json = await apiFetch(`/lambda/${selected.id}`, { method: "DELETE" }); if (json.success) { showNotif("Function berhasil dihapus", "success"); setSelected(null); fetchFunctions(); } }}
                    className="p-1.5 rounded hover:bg-red-100 text-red-600"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>

              <div className="border-b border-gray-200">
                <div className="flex">
                  {[
                    { id: "detail", label: "Detail", icon: Activity },
                    { id: "code", label: "Code", icon: FileText },
                    { id: "invoke", label: "Invoke", icon: Play },
                    { id: "logs", label: "Logs", icon: RefreshCw },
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
                {activeTab === "detail" && (
                  <div className="grid grid-cols-2 gap-6">
                    <dl className="space-y-3">
                      <div><dt className="text-xs text-gray-500">Function ID</dt><dd className="text-sm font-mono">{selected.id}</dd></div>
                      <div><dt className="text-xs text-gray-500">Runtime</dt><dd className="text-sm">{selected.runtime}</dd></div>
                      <div><dt className="text-xs text-gray-500">Handler</dt><dd className="text-sm font-mono">{selected.handler}</dd></div>
                      <div><dt className="text-xs text-gray-500">ARN</dt><dd className="text-sm font-mono text-xs break-all">{selected.functionArn}</dd></div>
                    </dl>
                    <dl className="space-y-3">
                      <div><dt className="text-xs text-gray-500">Total Invocations</dt><dd className="text-sm">{metrics?.totalInvocations || 0}</dd></div>
                      <div><dt className="text-xs text-gray-500">Rata-rata Exec Time</dt><dd className="text-sm">{metrics?.avgExecutionTime || 0} ms</dd></div>
                      <div><dt className="text-xs text-gray-500">Cold Start</dt><dd className="text-sm">{metrics?.coldStartTime || 0} ms</dd></div>
                      <div><dt className="text-xs text-gray-500">Terakhir</dt><dd className="text-sm">{metrics?.lastExecutionTime ? `${metrics.lastExecutionTime} ms` : "-"}</dd></div>
                    </dl>
                  </div>
                )}

                {activeTab === "code" && (
                  <div>
                    <textarea
                      value={code}
                      onChange={(e) => setCode(e.target.value)}
                      className="w-full h-64 px-4 py-3 border border-gray-200 rounded-lg text-sm font-mono focus:outline-none focus:ring-2 focus:ring-aws-orange/20 focus:border-aws-orange"
                      spellCheck={false}
                    />
                    <button
                      onClick={handleUpdateCode}
                      disabled={loadingCode}
                      className="mt-3 flex items-center gap-2 px-4 py-2 bg-aws-orange text-white rounded-lg hover:bg-aws-orange/90 disabled:opacity-50 text-sm"
                    >
                      <Save className="w-4 h-4" /> {loadingCode ? "Menyimpan..." : "Simpan Code"}
                    </button>
                  </div>
                )}

                {activeTab === "invoke" && (
                  <div>
                    <div className="mb-4">
                      <label className="block text-sm font-medium text-gray-700 mb-1">Payload (JSON)</label>
                      <textarea
                        value={invokePayload}
                        onChange={(e) => setInvokePayload(e.target.value)}
                        className="w-full h-24 px-4 py-3 border border-gray-200 rounded-lg text-sm font-mono focus:outline-none focus:ring-2 focus:ring-aws-orange/20 focus:border-aws-orange"
                        spellCheck={false}
                      />
                    </div>
                    <button
                      onClick={handleInvoke}
                      disabled={invokeLoading}
                      className="flex items-center gap-2 px-4 py-2 bg-aws-orange text-white rounded-lg hover:bg-aws-orange/90 disabled:opacity-50 text-sm"
                    >
                      <Play className="w-4 h-4" /> {invokeLoading ? "Invoking..." : "Invoke"}
                    </button>

                    {invokeResult && (
                      <div className="mt-4">
                        <h4 className="text-sm font-medium text-gray-700 mb-2">Hasil</h4>
                        <div className="bg-gray-900 text-green-400 p-4 rounded-lg text-sm font-mono overflow-auto max-h-64 whitespace-pre-wrap">
                          {JSON.stringify(invokeResult, null, 2)}
                        </div>
                      </div>
                    )}
                  </div>
                )}

                {activeTab === "logs" && (
                  <div>
                    <div className="flex items-center justify-between mb-4">
                      <h4 className="text-sm font-medium text-gray-700">Execution Logs</h4>
                      <button onClick={loadLogs} className="flex items-center gap-1 text-xs text-gray-500 hover:text-gray-700">
                        <RefreshCw className="w-3 h-3" /> Refresh
                      </button>
                    </div>
                    {logs.length === 0 ? (
                      <p className="text-sm text-gray-400 text-center py-8">Belum ada eksekusi</p>
                    ) : (
                      <div className="space-y-2">
                        {[...logs].reverse().map((log: any, i: number) => (
                          <div key={i} className="bg-gray-50 rounded-lg p-3">
                            <div className="flex items-center justify-between text-xs text-gray-500 mb-1">
                              <span>{new Date(log.timestamp).toLocaleString("id-ID")}</span>
                              <span>{log.executionTime} ms</span>
                            </div>
                            <pre className="text-xs font-mono text-gray-700 whitespace-pre-wrap">
                              {JSON.stringify(log.response, null, 2)}
                            </pre>
                            {log.logs && (
                              <pre className="mt-1 text-xs text-gray-400 font-mono whitespace-pre-wrap">{log.logs}</pre>
                            )}
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                )}
              </div>
            </div>
          ) : (
            <div className="flex items-center justify-center h-64">
              <div className="text-center">
                <Code2 className="w-16 h-16 text-gray-200 mx-auto mb-3" />
                <p className="text-gray-500">Pilih function untuk melihat detail</p>
              </div>
            </div>
          )}
        </div>
      </div>

      {showCreate && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40">
          <div className="bg-white rounded-xl w-full max-w-2xl shadow-xl max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between px-6 py-4 border-b border-gray-200">
              <h3 className="text-lg font-semibold">Buat Lambda Function</h3>
              <button onClick={() => setShowCreate(false)} className="p-1 rounded hover:bg-gray-100"><X className="w-5 h-5" /></button>
            </div>
            <div className="px-6 py-4 space-y-4">
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">Nama Function</label>
                <input
                  type="text"
                  placeholder="my-function"
                  value={createData.name}
                  onChange={(e) => setCreateData({ ...createData, name: e.target.value })}
                  className="w-full px-4 py-2.5 border border-gray-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-aws-orange/20 focus:border-aws-orange"
                />
              </div>
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-2">Runtime</label>
                <div className="flex gap-2">
                  {RUNTIME_OPTIONS.map((rt) => (
                    <button
                      key={rt.id}
                      onClick={() => {
                        setCreateData({ ...createData, runtime: rt.id, code: DEFAULT_CODE[rt.id] });
                      }}
                      className={cn("px-4 py-2 text-sm rounded-lg border", createData.runtime === rt.id ? "border-aws-orange bg-aws-orange/5" : "border-gray-200 hover:border-gray-300")}
                    >
                      {rt.name}
                    </button>
                  ))}
                </div>
              </div>
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">Handler (opsional)</label>
                <input
                  type="text"
                  placeholder={createData.runtime.startsWith("node") ? "index.handler" : "lambda_function.handler"}
                  value={createData.handler}
                  onChange={(e) => setCreateData({ ...createData, handler: e.target.value })}
                  className="w-full px-4 py-2.5 border border-gray-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-aws-orange/20 focus:border-aws-orange font-mono text-sm"
                />
              </div>
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">Kode Function</label>
                <textarea
                  value={createData.code}
                  onChange={(e) => setCreateData({ ...createData, code: e.target.value })}
                  className="w-full h-48 px-4 py-3 border border-gray-200 rounded-lg text-sm font-mono focus:outline-none focus:ring-2 focus:ring-aws-orange/20 focus:border-aws-orange"
                  spellCheck={false}
                />
              </div>
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">Environment Variables (JSON)</label>
                <textarea
                  value={createData.envVars}
                  onChange={(e) => setCreateData({ ...createData, envVars: e.target.value })}
                  className="w-full h-20 px-4 py-2 border border-gray-200 rounded-lg text-sm font-mono focus:outline-none focus:ring-2 focus:ring-aws-orange/20 focus:border-aws-orange"
                  placeholder='{"KEY": "VALUE"}'
                  spellCheck={false}
                />
              </div>
            </div>
            <div className="px-6 py-4 border-t border-gray-200 flex justify-end gap-3">
              <button onClick={() => setShowCreate(false)} className="px-4 py-2 text-sm border border-gray-200 rounded-lg hover:bg-gray-50">Batal</button>
              <button onClick={handleCreate} disabled={!createData.name.trim()} className="px-4 py-2 text-sm bg-aws-orange text-white rounded-lg hover:bg-aws-orange/90 disabled:opacity-50">Buat Function</button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
