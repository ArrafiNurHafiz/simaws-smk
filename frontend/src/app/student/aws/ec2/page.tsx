"use client";

import { useEffect, useState, useCallback } from "react";
import { useAwsStore, type Ec2Instance } from "@/stores/awsStore";
import { Toast, type ToastType } from "@/components/shared/Toast";
import { cn } from "@/lib/utils";
import { getAuthToken } from "@/lib/utils";
import {
  Server,
  Play,
  Square,
  RotateCcw,
  Trash2,
  Plus,
  RefreshCw,
  Loader2,
  Monitor,
  Terminal,
  Shield,
  X,
  Activity,
  ExternalLink,
  ChevronRight,
} from "lucide-react";
import { LineChart, Line, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer } from "recharts";

const AMI_OPTIONS = [
  { id: "ubuntu-22.04", name: "Ubuntu 22.04 LTS", image: "ubuntu:22.04", user: "ubuntu" },
  { id: "amazon-linux-2", name: "Amazon Linux 2", image: "amazonlinux:2", user: "ec2-user" },
  { id: "alpine", name: "Alpine Linux", image: "alpine:latest", user: "root" },
];

const INSTANCE_TYPE_OPTIONS = [
  { id: "t2.micro", name: "t2.micro", cpu: 0.25, memory: 128, desc: "1 vCPU · 128 MB RAM" },
  { id: "t2.small", name: "t2.small", cpu: 0.5, memory: 256, desc: "1 vCPU · 256 MB RAM" },
  { id: "t2.medium", name: "t2.medium", cpu: 1, memory: 512, desc: "1 vCPU · 512 MB RAM" },
];

export default function EC2Page() {
  const { instances, isLoading, fetchInstances, launchInstance } = useAwsStore();
  const [toast, setToast] = useState<{ message: string; type: ToastType } | null>(null);
  const [showLaunchWizard, setShowLaunchWizard] = useState(false);
  const [selectedInstance, setSelectedInstance] = useState<Ec2Instance | null>(null);
  const [activeTab, setActiveTab] = useState<"description" | "monitoring" | "console" | "security">("description");
  const [consoleOutput, setConsoleOutput] = useState("");
  const [statsHistory, setStatsHistory] = useState<{ time: string; cpu: number; memory: number }[]>([]);
  const [confirmAction, setConfirmAction] = useState<{ action: string; instance: Ec2Instance } | null>(null);
  const [wizardStep, setWizardStep] = useState(1);
  const [wizardData, setWizardData] = useState({
    name: "",
    ami: "ubuntu-22.04",
    instanceType: "t2.micro",
    securityGroupId: "",
  });
  const [mounted, setMounted] = useState(false);
  useEffect(() => { setMounted(true); }, []);

  const showNotif = useCallback((message: string, type: ToastType = "info") => {
    setToast({ message, type });
  }, []);

  useEffect(() => {
    fetchInstances();
  }, [fetchInstances]);

  useEffect(() => {
    if (!selectedInstance) return;
    if (activeTab !== "monitoring") return;

    const ac = new AbortController();
    const fetchStats = async () => {
      try {
        const accessToken = getAuthToken();
        const baseUrl = process.env.NEXT_PUBLIC_API_URL || "http://localhost:3000";
        const res = await fetch(`${baseUrl}/api/ec2/${selectedInstance.id}/stats`, {
          signal: ac.signal,
          headers: { Authorization: `Bearer ${accessToken}` },
        });
        const json = await res.json();
        if (json.success) {
          const now = new Date().toLocaleTimeString("id-ID");
          setStatsHistory((prev) => {
            const next = [...prev, { time: now, cpu: json.data.stats.cpuPercent, memory: json.data.stats.memoryPercent }];
            return next.slice(-20);
          });
        }
      } catch {}
    };

    fetchStats();
    const interval = setInterval(fetchStats, 5000);
    return () => { clearInterval(interval); ac.abort(); };
  }, [selectedInstance, activeTab]);

  useEffect(() => {
    if (!selectedInstance || activeTab !== "console") return;
    const fetchConsole = async () => {
      try {
        const accessToken = getAuthToken();
        const baseUrl = process.env.NEXT_PUBLIC_API_URL || "http://localhost:3000";
        const res = await fetch(`${baseUrl}/api/ec2/${selectedInstance.id}/console`, {
          headers: { Authorization: `Bearer ${accessToken}` },
        });
        const json = await res.json();
        if (json.success) {
          setConsoleOutput(json.data.output || "(tidak ada output)");
        }
      } catch {
        setConsoleOutput("Gagal mengambil console output");
      }
    };
    fetchConsole();
  }, [selectedInstance, activeTab]);

  async function handleInstanceAction(instance: Ec2Instance, action: string) {
    const accessToken = getAuthToken();
    const baseUrl = process.env.NEXT_PUBLIC_API_URL || "http://localhost:3000";

    try {
      const method = action === "terminate" ? "DELETE" : "POST";
      const url = action === "terminate"
        ? `${baseUrl}/api/ec2/${instance.id}`
        : `${baseUrl}/api/ec2/${instance.id}/${action}`;

      const res = await fetch(url, {
        method,
        headers: { Authorization: `Bearer ${accessToken}`, "Content-Type": "application/json" },
        credentials: "include",
      });
      const json = await res.json();

      if (json.success) {
        const actionLabels: Record<string, string> = {
          start: "Instance dijalankan",
          stop: "Instance dihentikan",
          reboot: "Instance di-reboot",
          terminate: "Instance dihentikan",
        };
        showNotif(actionLabels[action] || "Berhasil", "success");
        setConfirmAction(null);
        fetchInstances();

        if (selectedInstance && selectedInstance.id === instance.id) {
          if (action === "terminate") {
            setSelectedInstance(null);
          } else {
            setSelectedInstance((prev) => prev ? { ...prev, state: action === "start" ? "RUNNING" : action === "stop" ? "STOPPED" : prev.state } : null);
          }
        }
      } else {
        showNotif(json.message || "Gagal", "error");
      }
    } catch {
      showNotif("Gagal terhubung ke server", "error");
    }
    setConfirmAction(null);
  }

  async function handleLaunch() {
    const result = await launchInstance({
      name: wizardData.name,
      ami: wizardData.ami,
      instanceType: wizardData.instanceType,
      securityGroupId: wizardData.securityGroupId || undefined,
    });
    showNotif(
      result.success ? `Instance ${wizardData.name} berhasil diluncurkan` : result.message || "Gagal meluncurkan instance",
      result.success ? "success" : "error"
    );
    if (result.success) {
      setShowLaunchWizard(false);
      setWizardStep(1);
      setWizardData({ name: "", ami: "ubuntu-22.04", instanceType: "t2.micro", securityGroupId: "" });
    }
  }

  function getStateBadge(state: string) {
    const styles: Record<string, string> = {
      RUNNING: "bg-green-100 text-green-700 border-green-200",
      STOPPED: "bg-gray-100 text-gray-600 border-gray-200",
      TERMINATED: "bg-red-100 text-red-700 border-red-200",
      PENDING: "bg-yellow-100 text-yellow-700 border-yellow-200",
    };
    const labels: Record<string, string> = {
      RUNNING: "Running",
      STOPPED: "Stopped",
      TERMINATED: "Terminated",
      PENDING: "Pending",
    };
    return (
      <span className={cn("px-2.5 py-0.5 rounded-full text-xs font-medium border", styles[state] || "bg-gray-100 text-gray-600")}>
        {labels[state] || state}
      </span>
    );
  }

  function formatDate(date: string) {
    return new Date(date).toLocaleDateString("id-ID", {
      year: "numeric",
      month: "short",
      day: "numeric",
      hour: "2-digit",
      minute: "2-digit",
    });
  }

  const runningCount = instances.filter((i) => i.state === "RUNNING").length;
  const stoppedCount = instances.filter((i) => i.state === "STOPPED").length;
  const terminatedCount = instances.filter((i) => i.state === "TERMINATED").length;

  return (
    <div className="min-h-screen bg-gray-50">
      {toast && <Toast message={toast.message} type={toast.type} onClose={() => setToast(null)} />}

      <header className="bg-white border-b border-gray-200 px-6 py-4">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-3">
            <Server className="w-6 h-6 text-aws-orange" />
            <h1 className="text-xl font-bold text-gray-900">EC2 Dashboard</h1>
          </div>
          <button
            onClick={() => setShowLaunchWizard(true)}
            className="flex items-center gap-2 px-4 py-2 bg-aws-orange text-white rounded-lg hover:bg-aws-orange/90 transition-colors text-sm font-medium"
          >
            <Plus className="w-4 h-4" />
            Launch Instance
          </button>
        </div>
      </header>

      <div className="p-6 grid grid-cols-3 gap-4">
        <div className="bg-white rounded-xl p-4 border border-gray-200 flex items-center gap-4">
          <div className="w-10 h-10 rounded-lg bg-green-100 flex items-center justify-center">
            <Activity className="w-5 h-5 text-green-600" />
          </div>
          <div>
            <p className="text-2xl font-bold text-gray-900">{runningCount}</p>
            <p className="text-sm text-gray-500">Running</p>
          </div>
        </div>
        <div className="bg-white rounded-xl p-4 border border-gray-200 flex items-center gap-4">
          <div className="w-10 h-10 rounded-lg bg-gray-100 flex items-center justify-center">
            <Square className="w-5 h-5 text-gray-600" />
          </div>
          <div>
            <p className="text-2xl font-bold text-gray-900">{stoppedCount}</p>
            <p className="text-sm text-gray-500">Stopped</p>
          </div>
        </div>
        <div className="bg-white rounded-xl p-4 border border-gray-200 flex items-center gap-4">
          <div className="w-10 h-10 rounded-lg bg-red-100 flex items-center justify-center">
            <Trash2 className="w-5 h-5 text-red-600" />
          </div>
          <div>
            <p className="text-2xl font-bold text-gray-900">{terminatedCount}</p>
            <p className="text-sm text-gray-500">Terminated</p>
          </div>
        </div>
      </div>

      <div className="px-6">
        <div className="flex items-center justify-between mb-4">
          <h2 className="text-lg font-semibold text-gray-900">Instances</h2>
          <button
            onClick={fetchInstances}
            className="p-2 rounded-lg hover:bg-gray-100 text-gray-500"
          >
            <RefreshCw className="w-4 h-4" />
          </button>
        </div>

        <div className="bg-white rounded-xl border border-gray-200 overflow-hidden">
          {isLoading.instances ? (
            <div className="flex items-center justify-center py-16">
              <Loader2 className="w-8 h-8 animate-spin text-gray-400" />
            </div>
          ) : instances.length === 0 ? (
            <div className="text-center py-16">
              <Server className="w-12 h-12 text-gray-300 mx-auto mb-3" />
              <p className="text-gray-500 font-medium">Belum ada instance</p>
              <p className="text-sm text-gray-400 mt-1">Klik &quot;Launch Instance&quot; untuk memulai</p>
            </div>
          ) : (
            <table className="w-full">
              <thead>
                <tr className="border-b border-gray-200 text-left text-xs text-gray-500 uppercase bg-gray-50">
                  <th className="px-6 py-3 font-medium">Nama</th>
                  <th className="px-6 py-3 font-medium">Instance ID</th>
                  <th className="px-6 py-3 font-medium">State</th>
                  <th className="px-6 py-3 font-medium">Tipe</th>
                  <th className="px-6 py-3 font-medium">AMI</th>
                  <th className="px-6 py-3 font-medium">IP Public</th>
                  <th className="px-6 py-3 font-medium">Aksi</th>
                </tr>
              </thead>
              <tbody>
                {instances.map((inst) => (
                  <tr
                    key={inst.id}
                    className={cn(
                      "border-b border-gray-100 hover:bg-gray-50 transition-colors cursor-pointer",
                      selectedInstance?.id === inst.id && "bg-aws-orange/5"
                    )}
                    onClick={() => { setSelectedInstance(inst); setActiveTab("description"); setStatsHistory([]); }}
                  >
                    <td className="px-6 py-4">
                      <div className="flex items-center gap-3">
                        <Server className="w-4 h-4 text-gray-400" />
                        <span className="text-sm font-medium text-gray-900">{inst.name}</span>
                      </div>
                    </td>
                    <td className="px-6 py-4 text-sm text-gray-500 font-mono">{inst.id.substring(0, 8)}</td>
                    <td className="px-6 py-4">{getStateBadge(inst.state)}</td>
                    <td className="px-6 py-4 text-sm text-gray-500">{inst.instanceType}</td>
                    <td className="px-6 py-4 text-sm text-gray-500">{inst.ami}</td>
                    <td className="px-6 py-4 text-sm text-gray-500 font-mono">{inst.publicIp || "-"}</td>
                    <td className="px-6 py-4">
                      <div className="flex items-center gap-1" onClick={(e) => e.stopPropagation()}>
                        {inst.state === "STOPPED" && (
                          <button
                            onClick={() => setConfirmAction({ action: "start", instance: inst })}
                            className="p-1.5 rounded hover:bg-green-100 text-green-600"
                            title="Start"
                          >
                            <Play className="w-3.5 h-3.5" />
                          </button>
                        )}
                        {inst.state === "RUNNING" && (
                          <>
                            <button
                              onClick={() => setConfirmAction({ action: "stop", instance: inst })}
                              className="p-1.5 rounded hover:bg-yellow-100 text-yellow-600"
                              title="Stop"
                            >
                              <Square className="w-3.5 h-3.5" />
                            </button>
                            <button
                              onClick={() => setConfirmAction({ action: "reboot", instance: inst })}
                              className="p-1.5 rounded hover:bg-blue-100 text-blue-600"
                              title="Reboot"
                            >
                              <RotateCcw className="w-3.5 h-3.5" />
                            </button>
                          </>
                        )}
                        {inst.state !== "TERMINATED" && (
                          <button
                            onClick={() => setConfirmAction({ action: "terminate", instance: inst })}
                            className="p-1.5 rounded hover:bg-red-100 text-red-600"
                            title="Terminate"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
      </div>

      {selectedInstance && (
        <div className="mt-6 px-6 pb-6">
          <div className="bg-white rounded-xl border border-gray-200">
            <div className="px-6 py-4 border-b border-gray-200 flex items-center justify-between">
              <div className="flex items-center gap-3">
                <Server className="w-5 h-5 text-gray-400" />
                <h3 className="font-semibold text-gray-900">{selectedInstance.name}</h3>
                {getStateBadge(selectedInstance.state)}
              </div>
              <div className="flex items-center gap-2">
                {selectedInstance.state === "RUNNING" && (
                  <div className="flex items-center gap-1 text-xs text-gray-500 bg-gray-100 px-3 py-1.5 rounded-lg">
                    <Terminal className="w-3 h-3" />
                    <span>SSH: ssh {selectedInstance.ami === "amazon-linux-2" ? "ec2-user" : selectedInstance.ami === "alpine" ? "root" : "ubuntu"}@{selectedInstance.publicIp}</span>
                  </div>
                )}
              </div>
            </div>

            <div className="border-b border-gray-200">
              <div className="flex">
                {[
                  { id: "description", label: "Deskripsi", icon: Server },
                  { id: "monitoring", label: "Monitoring", icon: Activity },
                  { id: "console", label: "Console", icon: Terminal },
                  { id: "security", label: "Security", icon: Shield },
                ].map((tab) => (
                  <button
                    key={tab.id}
                    onClick={() => setActiveTab(tab.id as typeof activeTab)}
                    className={cn(
                      "flex items-center gap-2 px-5 py-3 text-sm font-medium border-b-2 transition-colors",
                      activeTab === tab.id
                        ? "border-aws-orange text-aws-orange"
                        : "border-transparent text-gray-500 hover:text-gray-700"
                    )}
                  >
                    <tab.icon className="w-4 h-4" />
                    {tab.label}
                  </button>
                ))}
              </div>
            </div>

            <div className="p-6">
              {activeTab === "description" && (
                <div className="grid grid-cols-2 gap-6">
                  <div>
                    <dl className="space-y-3">
                      <div><dt className="text-xs text-gray-500">Instance ID</dt><dd className="text-sm font-mono">{selectedInstance.id}</dd></div>
                      <div><dt className="text-xs text-gray-500">AMI</dt><dd className="text-sm">{selectedInstance.ami}</dd></div>
                      <div><dt className="text-xs text-gray-500">Tipe Instance</dt><dd className="text-sm">{selectedInstance.instanceType}</dd></div>
                      <div><dt className="text-xs text-gray-500">Dibuat</dt><dd className="text-sm">{formatDate(selectedInstance.createdAt)}</dd></div>
                    </dl>
                  </div>
                  <div>
                    <dl className="space-y-3">
                      <div><dt className="text-xs text-gray-500">Public IP</dt><dd className="text-sm font-mono">{selectedInstance.publicIp || "-"}</dd></div>
                      <div><dt className="text-xs text-gray-500">Private IP</dt><dd className="text-sm font-mono">{selectedInstance.privateIp || "-"}</dd></div>
                      <div><dt className="text-xs text-gray-500">Container ID</dt><dd className="text-sm font-mono text-xs">{selectedInstance.containerId?.substring(0, 12) || "-"}</dd></div>
                      <div><dt className="text-xs text-gray-500">Security Groups</dt><dd className="text-sm">{selectedInstance.securityGroups.length > 0 ? selectedInstance.securityGroups.join(", ") : "Default"}</dd></div>
                    </dl>
                  </div>
                </div>
              )}

              {activeTab === "monitoring" && (
                <div>
                  <div className="mb-4">
                    <h4 className="text-sm font-medium text-gray-700 mb-3">CPU Usage (%)</h4>
                    <div className="h-48">
                      {mounted ? (
                        <ResponsiveContainer width="100%" height="100%">
                          <LineChart data={statsHistory}>
                            <CartesianGrid strokeDasharray="3 3" stroke="#f0f0f0" />
                            <XAxis dataKey="time" tick={{ fontSize: 10 }} stroke="#9ca3af" />
                            <YAxis domain={[0, 100]} tick={{ fontSize: 10 }} stroke="#9ca3af" />
                            <Tooltip />
                            <Line type="monotone" dataKey="cpu" stroke="#f97316" strokeWidth={2} dot={false} />
                          </LineChart>
                        </ResponsiveContainer>
                      ) : (
                        <div className="h-[300px] bg-gray-100 rounded animate-pulse" />
                      )}
                    </div>
                  </div>
                  <div>
                    <h4 className="text-sm font-medium text-gray-700 mb-3">Memory Usage (%)</h4>
                    <div className="h-48">
                      {mounted ? (
                        <ResponsiveContainer width="100%" height="100%">
                          <LineChart data={statsHistory}>
                            <CartesianGrid strokeDasharray="3 3" stroke="#f0f0f0" />
                            <XAxis dataKey="time" tick={{ fontSize: 10 }} stroke="#9ca3af" />
                            <YAxis domain={[0, 100]} tick={{ fontSize: 10 }} stroke="#9ca3af" />
                            <Tooltip />
                            <Line type="monotone" dataKey="memory" stroke="#3b82f6" strokeWidth={2} dot={false} />
                          </LineChart>
                        </ResponsiveContainer>
                      ) : (
                        <div className="h-[300px] bg-gray-100 rounded animate-pulse" />
                      )}
                    </div>
                  </div>
                  {statsHistory.length === 0 && (
                    <p className="text-center text-sm text-gray-400 py-8">Memuat data monitoring...</p>
                  )}
                </div>
              )}

              {activeTab === "console" && (
                <pre className="bg-gray-900 text-green-400 p-4 rounded-lg text-sm font-mono overflow-auto max-h-96 whitespace-pre-wrap">
                  {consoleOutput || "Memuat console output..."}
                </pre>
              )}

              {activeTab === "security" && (
                <div>
                  <p className="text-sm text-gray-500 mb-4">Security groups yang terkait dengan instance ini.</p>
                  <div className="bg-gray-50 rounded-lg p-4">
                    <h4 className="text-sm font-medium text-gray-700 mb-2">Inbound Rules</h4>
                    <div className="text-sm text-gray-500">
                      {selectedInstance.securityGroups.length > 0 ? (
                        <p>SSH (22) - {selectedInstance.publicIp || "0.0.0.0/0"}</p>
                      ) : (
                        <p>Default: SSH (22) diizinkan dari semua sumber</p>
                      )}
                    </div>
                  </div>
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {showLaunchWizard && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40">
          <div className="bg-white rounded-xl w-full max-w-lg shadow-xl max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between px-6 py-4 border-b border-gray-200">
              <h3 className="text-lg font-semibold">Launch Instance</h3>
              <button onClick={() => setShowLaunchWizard(false)} className="p-1 rounded hover:bg-gray-100">
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="px-6 py-4">
              <div className="flex items-center gap-2 mb-6">
                {[1, 2, 3, 4].map((step) => (
                  <div key={step} className="flex items-center gap-2">
                    <div className={cn(
                      "w-7 h-7 rounded-full flex items-center justify-center text-xs font-medium",
                      wizardStep >= step ? "bg-aws-orange text-white" : "bg-gray-200 text-gray-500"
                    )}>
                      {step}
                    </div>
                    {step < 4 && <div className={cn("w-8 h-0.5", wizardStep > step ? "bg-aws-orange" : "bg-gray-200")} />}
                  </div>
                ))}
              </div>

              {wizardStep === 1 && (
                <div>
                  <h4 className="font-medium text-gray-900 mb-4">Langkah 1: Pilih Nama dan AMI</h4>
                  <div className="mb-4">
                    <label className="block text-sm font-medium text-gray-700 mb-1">Nama Instance</label>
                    <input
                      type="text"
                      placeholder="My Instance"
                      value={wizardData.name}
                      onChange={(e) => setWizardData({ ...wizardData, name: e.target.value })}
                      className="w-full px-4 py-2.5 border border-gray-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-aws-orange/20 focus:border-aws-orange"
                    />
                  </div>
                  <div>
                    <label className="block text-sm font-medium text-gray-700 mb-2">Amazon Machine Image (AMI)</label>
                    <div className="space-y-2">
                      {AMI_OPTIONS.map((ami) => (
                        <button
                          key={ami.id}
                          onClick={() => setWizardData({ ...wizardData, ami: ami.id })}
                          className={cn(
                            "w-full text-left px-4 py-3 rounded-lg border transition-colors",
                            wizardData.ami === ami.id
                              ? "border-aws-orange bg-aws-orange/5"
                              : "border-gray-200 hover:border-gray-300"
                          )}
                        >
                          <p className="text-sm font-medium text-gray-900">{ami.name}</p>
                          <p className="text-xs text-gray-500">Image: {ami.image} · User: {ami.user}</p>
                        </button>
                      ))}
                    </div>
                  </div>
                </div>
              )}

              {wizardStep === 2 && (
                <div>
                  <h4 className="font-medium text-gray-900 mb-4">Langkah 2: Pilih Tipe Instance</h4>
                  <div className="space-y-2">
                    {INSTANCE_TYPE_OPTIONS.map((type) => (
                      <button
                        key={type.id}
                        onClick={() => setWizardData({ ...wizardData, instanceType: type.id })}
                        className={cn(
                          "w-full text-left px-4 py-3 rounded-lg border transition-colors",
                          wizardData.instanceType === type.id
                            ? "border-aws-orange bg-aws-orange/5"
                            : "border-gray-200 hover:border-gray-300"
                        )}
                      >
                        <p className="text-sm font-medium text-gray-900">{type.name}</p>
                        <p className="text-xs text-gray-500">{type.desc}</p>
                      </button>
                    ))}
                  </div>
                </div>
              )}

              {wizardStep === 3 && (
                <div>
                  <h4 className="font-medium text-gray-900 mb-4">Langkah 3: Security Group</h4>
                  <p className="text-sm text-gray-500 mb-4">Security group default akan digunakan. Aturan SSH (port 22) diizinkan.</p>
                  <div className="bg-gray-50 rounded-lg p-4">
                    <div className="flex items-center justify-between text-sm">
                      <span className="font-medium text-gray-700">Default Security Group</span>
                      <span className="text-xs text-gray-500">SSH (22) · 0.0.0.0/0</span>
                    </div>
                  </div>
                </div>
              )}

              {wizardStep === 4 && (
                <div>
                  <h4 className="font-medium text-gray-900 mb-4">Langkah 4: Review dan Launch</h4>
                  <div className="bg-gray-50 rounded-lg p-4 space-y-3">
                    <div className="flex justify-between text-sm">
                      <span className="text-gray-500">Nama</span>
                      <span className="font-medium">{wizardData.name}</span>
                    </div>
                    <div className="flex justify-between text-sm">
                      <span className="text-gray-500">AMI</span>
                      <span className="font-medium">{AMI_OPTIONS.find((a) => a.id === wizardData.ami)?.name}</span>
                    </div>
                    <div className="flex justify-between text-sm">
                      <span className="text-gray-500">Tipe Instance</span>
                      <span className="font-medium">{wizardData.instanceType}</span>
                    </div>
                    <div className="flex justify-between text-sm">
                      <span className="text-gray-500">Security Group</span>
                      <span className="font-medium">Default</span>
                    </div>
                  </div>
                </div>
              )}
            </div>

            <div className="px-6 py-4 border-t border-gray-200 flex justify-between">
              <button
                onClick={() => setWizardStep(Math.max(1, wizardStep - 1))}
                disabled={wizardStep === 1}
                className="px-4 py-2 text-sm border border-gray-200 rounded-lg hover:bg-gray-50 disabled:opacity-50"
              >
                Sebelumnya
              </button>
              {wizardStep < 4 ? (
                <button
                  onClick={() => setWizardStep(wizardStep + 1)}
                  disabled={wizardStep === 1 && !wizardData.name.trim()}
                  className="px-4 py-2 text-sm bg-aws-orange text-white rounded-lg hover:bg-aws-orange/90 disabled:opacity-50"
                >
                  Selanjutnya
                </button>
              ) : (
                <button
                  onClick={handleLaunch}
                  className="px-6 py-2 text-sm bg-aws-orange text-white rounded-lg hover:bg-aws-orange/90"
                >
                  Launch
                </button>
              )}
            </div>
          </div>
        </div>
      )}

      {confirmAction && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40">
          <div className="bg-white rounded-xl p-6 w-full max-w-md shadow-xl">
            <div className="flex items-center gap-3 mb-4">
              <div className={cn(
                "w-10 h-10 rounded-full flex items-center justify-center",
                confirmAction.action === "terminate" ? "bg-red-100" : "bg-yellow-100"
              )}>
                {confirmAction.action === "terminate" ? (
                  <Trash2 className="w-5 h-5 text-red-600" />
                ) : confirmAction.action === "stop" ? (
                  <Square className="w-5 h-5 text-yellow-600" />
                ) : (
                  <RotateCcw className="w-5 h-5 text-blue-600" />
                )}
              </div>
              <div>
                <h3 className="text-lg font-semibold capitalize">{confirmAction.action} Instance</h3>
                <p className="text-sm text-gray-500">
                  {confirmAction.action === "terminate"
                    ? `Instance "${confirmAction.instance.name}" akan dihentikan permanen.`
                    : confirmAction.action === "stop"
                    ? `Instance "${confirmAction.instance.name}" akan dihentikan.`
                    : `Instance "${confirmAction.instance.name}" akan di-${confirmAction.action}.`}
                </p>
              </div>
            </div>
            <div className="flex justify-end gap-3">
              <button
                onClick={() => setConfirmAction(null)}
                className="px-4 py-2 text-sm border border-gray-200 rounded-lg hover:bg-gray-50"
              >
                Batal
              </button>
              <button
                onClick={() => handleInstanceAction(confirmAction.instance, confirmAction.action)}
                className={cn(
                  "px-4 py-2 text-sm text-white rounded-lg",
                  confirmAction.action === "terminate" ? "bg-red-600 hover:bg-red-700" : "bg-aws-orange hover:bg-aws-orange/90"
                )}
              >
                Konfirmasi
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
