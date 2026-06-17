"use client";

import { useEffect, useState, useCallback } from "react";
import { Toast, type ToastType } from "@/components/shared/Toast";
import { cn, getAuthToken } from "@/lib/utils";
import {
  Network,
  Plus,
  RefreshCw,
  Loader2,
  Trash2,
  Globe,
  Route,
  Shield,
  Layers,
  X,
  ChevronRight,
} from "lucide-react";

interface Vpc {
  id: string;
  name: string;
  cidrBlock: string;
  subnets: SubnetConfig[];
  igw: boolean;
  natGateway: boolean;
  routeTables: RouteTableConfig[];
}

interface SubnetConfig {
  id: string;
  name: string;
  cidr: string;
  az: string;
  isPublic: boolean;
}

interface RouteTableConfig {
  id: string;
  name: string;
  routes: { destination: string; target: string; targetType: string }[];
  subnetIds: string[];
}

const API_URL = process.env.NEXT_PUBLIC_API_URL || "http://localhost:3000";

async function apiFetch(path: string, options: RequestInit = {}): Promise<any> {
  const token = getAuthToken();
  const headers: Record<string, string> = { "Content-Type": "application/json" };
  if (token) headers["Authorization"] = `Bearer ${token}`;
  const res = await fetch(`${API_URL}/api${path}`, { ...options, headers, credentials: "include" });
  return res.json();
}

export default function VpcPage() {
  const [vpcs, setVpcs] = useState<Vpc[]>([]);
  const [loading, setLoading] = useState(true);
  const [selectedVpc, setSelectedVpc] = useState<Vpc | null>(null);
  const [toast, setToast] = useState<{ message: string; type: ToastType } | null>(null);
  const [showCreate, setShowCreate] = useState(false);
  const [createData, setCreateData] = useState({ name: "", cidrBlock: "10.0.0.0/16" });
  const [showSubnetForm, setShowSubnetForm] = useState(false);
  const [subnetData, setSubnetData] = useState({ name: "", cidr: "10.0.1.0/24", isPublic: true });
  const [topology, setTopology] = useState<{ nodes: any[]; edges: any[] } | null>(null);
  const [showTopology, setShowTopology] = useState(false);

  const showNotif = useCallback((message: string, type: ToastType = "info") => setToast({ message, type }), []);

  const fetchVpcs = useCallback(async () => {
    setLoading(true);
    try {
      const json = await apiFetch("/vpc");
      if (json.success) setVpcs(json.data.vpcs);
    } catch { showNotif("Gagal memuat VPC", "error"); }
    finally { setLoading(false); }
  }, [showNotif]);

  useEffect(() => { fetchVpcs(); }, [fetchVpcs]);

  async function handleCreate() {
    const json = await apiFetch("/vpc", {
      method: "POST",
      body: JSON.stringify(createData),
    });
    if (json.success) {
      showNotif("VPC berhasil dibuat", "success");
      setShowCreate(false);
      setCreateData({ name: "", cidrBlock: "10.0.0.0/16" });
      fetchVpcs();
    } else {
      showNotif(json.message || "Gagal membuat VPC", "error");
    }
  }

  async function handleDelete(id: string) {
    const json = await apiFetch(`/vpc/${id}`, { method: "DELETE" });
    if (json.success) {
      showNotif("VPC berhasil dihapus", "success");
      if (selectedVpc?.id === id) setSelectedVpc(null);
      fetchVpcs();
    } else {
      showNotif(json.message || "Gagal menghapus VPC", "error");
    }
  }

  async function handleCreateSubnet() {
    if (!selectedVpc) return;
    const json = await apiFetch(`/vpc/${selectedVpc.id}/subnets`, {
      method: "POST",
      body: JSON.stringify(subnetData),
    });
    if (json.success) {
      showNotif("Subnet berhasil dibuat", "success");
      setShowSubnetForm(false);
      setSubnetData({ name: "", cidr: "10.0.1.0/24", isPublic: true });
      fetchVpcs();
    } else {
      showNotif(json.message || "Gagal membuat subnet", "error");
    }
  }

  async function handleDeleteSubnet(subnetId: string) {
    if (!selectedVpc) return;
    const json = await apiFetch(`/vpc/${selectedVpc.id}/subnets/${subnetId}`, { method: "DELETE" });
    if (json.success) {
      showNotif("Subnet berhasil dihapus", "success");
      fetchVpcs();
    } else {
      showNotif(json.message || "Gagal menghapus subnet", "error");
    }
  }

  async function handleCreateIgw() {
    if (!selectedVpc) return;
    const json = await apiFetch(`/vpc/${selectedVpc.id}/internet-gateway`, { method: "POST" });
    if (json.success) {
      showNotif("Internet Gateway berhasil dibuat", "success");
      fetchVpcs();
    } else {
      showNotif(json.message || "Gagal membuat IGW", "error");
    }
  }

  async function loadTopology() {
    if (!selectedVpc) return;
    try {
      const json = await apiFetch(`/vpc/${selectedVpc.id}/topology`);
      if (json.success) {
        setTopology(json.data.topology);
        setShowTopology(true);
      }
    } catch {
      showNotif("Gagal memuat topology", "error");
    }
  }

  function selectVpc(vpc: Vpc) {
    setSelectedVpc(vpc);
    setShowTopology(false);
    setTopology(null);
  }

  return (
    <div className="min-h-screen bg-gray-50">
      {toast && <Toast message={toast.message} type={toast.type} onClose={() => setToast(null)} />}

      <header className="bg-white border-b border-gray-200 px-6 py-4">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-3">
            <Network className="w-6 h-6 text-aws-orange" />
            <h1 className="text-xl font-bold text-gray-900">VPC Dashboard</h1>
          </div>
          <div className="flex items-center gap-2">
            <button onClick={fetchVpcs} className="p-2 rounded-lg hover:bg-gray-100 text-gray-500">
              <RefreshCw className="w-4 h-4" />
            </button>
            <button
              onClick={() => setShowCreate(true)}
              className="flex items-center gap-2 px-4 py-2 bg-aws-orange text-white rounded-lg hover:bg-aws-orange/90 transition-colors text-sm font-medium"
            >
              <Plus className="w-4 h-4" /> Buat VPC
            </button>
          </div>
        </div>
      </header>

      <div className="p-6 grid grid-cols-1 lg:grid-cols-3 gap-6">
        <div className="lg:col-span-1">
          <h2 className="text-lg font-semibold text-gray-900 mb-4">Daftar VPC</h2>
          <div className="bg-white rounded-xl border border-gray-200 overflow-hidden">
            {loading ? (
              <div className="flex items-center justify-center py-16">
                <Loader2 className="w-8 h-8 animate-spin text-gray-400" />
              </div>
            ) : vpcs.length === 0 ? (
              <div className="text-center py-16">
                <Network className="w-12 h-12 text-gray-300 mx-auto mb-3" />
                <p className="text-gray-500 font-medium">Belum ada VPC</p>
                <p className="text-sm text-gray-400 mt-1">Klik &quot;Buat VPC&quot; untuk memulai</p>
              </div>
            ) : (
              <div className="divide-y divide-gray-100">
                {vpcs.map((vpc) => (
                  <button
                    key={vpc.id}
                    onClick={() => selectVpc(vpc)}
                    className={cn(
                      "w-full text-left px-4 py-3 hover:bg-gray-50 transition-colors",
                      selectedVpc?.id === vpc.id && "bg-aws-orange/5"
                    )}
                  >
                    <div className="flex items-center justify-between">
                      <div className="flex items-center gap-2">
                        <Network className="w-4 h-4 text-gray-400" />
                        <span className="text-sm font-medium text-gray-900">{vpc.name}</span>
                      </div>
                      <ChevronRight className="w-4 h-4 text-gray-400" />
                    </div>
                    <p className="text-xs text-gray-500 mt-1 font-mono">{vpc.cidrBlock}</p>
                    <div className="flex gap-2 mt-1">
                      <span className="text-xs text-gray-400">{vpc.subnets.length} subnet</span>
                      {vpc.igw && <span className="text-xs text-green-600">IGW</span>}
                    </div>
                  </button>
                ))}
              </div>
            )}
          </div>
        </div>

        <div className="lg:col-span-2">
          {selectedVpc ? (
            <div>
              <div className="flex items-center justify-between mb-4">
                <h2 className="text-lg font-semibold text-gray-900">{selectedVpc.name}</h2>
                <div className="flex items-center gap-2">
                  <button
                    onClick={loadTopology}
                    className="px-3 py-1.5 text-sm border border-gray-200 rounded-lg hover:bg-gray-50"
                  >
                    Topologi
                  </button>
                  <button
                    onClick={() => handleDelete(selectedVpc.id)}
                    className="p-1.5 rounded hover:bg-red-100 text-red-600"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              </div>

              <div className="bg-white rounded-xl border border-gray-200 p-4 mb-4">
                <dl className="grid grid-cols-2 gap-4">
                  <div>
                    <dt className="text-xs text-gray-500">VPC ID</dt>
                    <dd className="text-sm font-mono">{selectedVpc.id}</dd>
                  </div>
                  <div>
                    <dt className="text-xs text-gray-500">CIDR Block</dt>
                    <dd className="text-sm font-mono">{selectedVpc.cidrBlock}</dd>
                  </div>
                  <div>
                    <dt className="text-xs text-gray-500">Internet Gateway</dt>
                    <dd className="text-sm">
                      {selectedVpc.igw ? (
                        <span className="text-green-600 font-medium">Terpasang</span>
                      ) : (
                        <button onClick={handleCreateIgw} className="text-aws-orange hover:underline text-sm">
                          Pasang IGW
                        </button>
                      )}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-xs text-gray-500">Route Tables</dt>
                    <dd className="text-sm">{selectedVpc.routeTables.length}</dd>
                  </div>
                </dl>
              </div>

              {showTopology && topology && (
                <div className="bg-white rounded-xl border border-gray-200 p-4 mb-4">
                  <h3 className="text-sm font-semibold text-gray-900 mb-3">Topologi VPC</h3>
                  <div className="flex flex-wrap gap-3">
                    {topology.nodes.map((node: any) => (
                      <div
                        key={node.id}
                        className={cn(
                          "px-3 py-2 rounded-lg text-xs font-medium border",
                          node.type === "vpc" && "bg-blue-50 border-blue-200 text-blue-700",
                          node.type === "subnet" && "bg-green-50 border-green-200 text-green-700",
                          node.type === "igw" && "bg-purple-50 border-purple-200 text-purple-700",
                          node.type === "route-table" && "bg-orange-50 border-orange-200 text-orange-700",
                          node.type === "nat" && "bg-red-50 border-red-200 text-red-700",
                        )}
                      >
                        {node.label}
                      </div>
                    ))}
                  </div>
                  <div className="mt-3 space-y-1">
                    {topology.edges.map((edge: any, i: number) => (
                      <div key={i} className="text-xs text-gray-500 flex items-center gap-2">
                        <span className="font-mono">{edge.from.substring(0, 8)}</span>
                        <span className="text-gray-300">→</span>
                        <span className="font-mono">{edge.to.substring(0, 8)}</span>
                        <span className="text-gray-400">({edge.label})</span>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              <div className="bg-white rounded-xl border border-gray-200">
                <div className="px-4 py-3 border-b border-gray-200 flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <Layers className="w-4 h-4 text-gray-400" />
                    <h3 className="text-sm font-semibold text-gray-900">Subnets</h3>
                  </div>
                  <button
                    onClick={() => setShowSubnetForm(true)}
                    className="flex items-center gap-1 px-3 py-1.5 text-xs bg-aws-orange text-white rounded-lg hover:bg-aws-orange/90"
                  >
                    <Plus className="w-3 h-3" /> Tambah Subnet
                  </button>
                </div>
                {selectedVpc.subnets.length === 0 ? (
                  <div className="text-center py-8">
                    <p className="text-sm text-gray-400">Belum ada subnet</p>
                  </div>
                ) : (
                  <table className="w-full">
                    <thead>
                      <tr className="border-b border-gray-100 text-left text-xs text-gray-500 uppercase bg-gray-50">
                        <th className="px-4 py-2 font-medium">Nama</th>
                        <th className="px-4 py-2 font-medium">CIDR</th>
                        <th className="px-4 py-2 font-medium">AZ</th>
                        <th className="px-4 py-2 font-medium">Tipe</th>
                        <th className="px-4 py-2 font-medium">Aksi</th>
                      </tr>
                    </thead>
                    <tbody>
                      {selectedVpc.subnets.map((subnet) => (
                        <tr key={subnet.id} className="border-b border-gray-50">
                          <td className="px-4 py-3 text-sm font-medium text-gray-900">{subnet.name}</td>
                          <td className="px-4 py-3 text-sm font-mono text-gray-500">{subnet.cidr}</td>
                          <td className="px-4 py-3 text-sm text-gray-500">{subnet.az}</td>
                          <td className="px-4 py-3 text-sm">
                            <span className={cn("px-2 py-0.5 rounded text-xs font-medium", subnet.isPublic ? "bg-green-100 text-green-700" : "bg-gray-100 text-gray-600")}>
                              {subnet.isPublic ? "Public" : "Private"}
                            </span>
                          </td>
                          <td className="px-4 py-3">
                            <button
                              onClick={() => handleDeleteSubnet(subnet.id)}
                              className="p-1 rounded hover:bg-red-100 text-red-500"
                            >
                              <Trash2 className="w-3 h-3" />
                            </button>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                )}
              </div>

              <div className="bg-white rounded-xl border border-gray-200 mt-4">
                <div className="px-4 py-3 border-b border-gray-200 flex items-center gap-2">
                  <Route className="w-4 h-4 text-gray-400" />
                  <h3 className="text-sm font-semibold text-gray-900">Route Tables</h3>
                </div>
                {selectedVpc.routeTables.map((rt) => (
                  <div key={rt.id} className="px-4 py-3 border-b border-gray-50 last:border-b-0">
                    <p className="text-sm font-medium text-gray-900">{rt.name}</p>
                    <p className="text-xs text-gray-500 font-mono mt-0.5">{rt.id}</p>
                    <div className="mt-2 space-y-1">
                      {rt.routes.map((r, i) => (
                        <div key={i} className="text-xs text-gray-600 flex items-center gap-2">
                          <span className="font-mono">{r.destination}</span>
                          <span className="text-gray-300">→</span>
                          <span>{r.targetType === "local" ? "local" : r.target}</span>
                        </div>
                      ))}
                    </div>
                    {rt.subnetIds.length > 0 && (
                      <p className="text-xs text-gray-400 mt-1">Subnets: {rt.subnetIds.length} terasosiasi</p>
                    )}
                  </div>
                ))}
              </div>
            </div>
          ) : (
            <div className="flex items-center justify-center h-64">
              <div className="text-center">
                <Network className="w-16 h-16 text-gray-200 mx-auto mb-3" />
                <p className="text-gray-500">Pilih VPC untuk melihat detail</p>
              </div>
            </div>
          )}
        </div>
      </div>

      {showCreate && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40">
          <div className="bg-white rounded-xl w-full max-w-md shadow-xl">
            <div className="flex items-center justify-between px-6 py-4 border-b border-gray-200">
              <h3 className="text-lg font-semibold">Buat VPC Baru</h3>
              <button onClick={() => setShowCreate(false)} className="p-1 rounded hover:bg-gray-100">
                <X className="w-5 h-5" />
              </button>
            </div>
            <div className="px-6 py-4 space-y-4">
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">Nama VPC</label>
                <input
                  type="text"
                  placeholder="My VPC"
                  value={createData.name}
                  onChange={(e) => setCreateData({ ...createData, name: e.target.value })}
                  className="w-full px-4 py-2.5 border border-gray-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-aws-orange/20 focus:border-aws-orange"
                />
              </div>
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">CIDR Block</label>
                <input
                  type="text"
                  value={createData.cidrBlock}
                  onChange={(e) => setCreateData({ ...createData, cidrBlock: e.target.value })}
                  className="w-full px-4 py-2.5 border border-gray-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-aws-orange/20 focus:border-aws-orange font-mono"
                />
                <p className="text-xs text-gray-400 mt-1">Gunakan format: x.x.x.x/xx</p>
              </div>
            </div>
            <div className="px-6 py-4 border-t border-gray-200 flex justify-end gap-3">
              <button onClick={() => setShowCreate(false)} className="px-4 py-2 text-sm border border-gray-200 rounded-lg hover:bg-gray-50">
                Batal
              </button>
              <button
                onClick={handleCreate}
                disabled={!createData.name.trim() || !createData.cidrBlock.trim()}
                className="px-4 py-2 text-sm bg-aws-orange text-white rounded-lg hover:bg-aws-orange/90 disabled:opacity-50"
              >
                Buat VPC
              </button>
            </div>
          </div>
        </div>
      )}

      {showSubnetForm && selectedVpc && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40">
          <div className="bg-white rounded-xl w-full max-w-md shadow-xl">
            <div className="flex items-center justify-between px-6 py-4 border-b border-gray-200">
              <h3 className="text-lg font-semibold">Tambah Subnet</h3>
              <button onClick={() => setShowSubnetForm(false)} className="p-1 rounded hover:bg-gray-100">
                <X className="w-5 h-5" />
              </button>
            </div>
            <div className="px-6 py-4 space-y-4">
              <p className="text-xs text-gray-500">
                VPC: {selectedVpc.name} ({selectedVpc.cidrBlock})
              </p>
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">Nama Subnet</label>
                <input
                  type="text"
                  placeholder="Subnet A"
                  value={subnetData.name}
                  onChange={(e) => setSubnetData({ ...subnetData, name: e.target.value })}
                  className="w-full px-4 py-2.5 border border-gray-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-aws-orange/20 focus:border-aws-orange"
                />
              </div>
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">CIDR</label>
                <input
                  type="text"
                  value={subnetData.cidr}
                  onChange={(e) => setSubnetData({ ...subnetData, cidr: e.target.value })}
                  className="w-full px-4 py-2.5 border border-gray-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-aws-orange/20 focus:border-aws-orange font-mono"
                />
              </div>
              <div className="flex items-center gap-3">
                <label className="text-sm font-medium text-gray-700">Tipe:</label>
                <button
                  onClick={() => setSubnetData({ ...subnetData, isPublic: true })}
                  className={cn("px-3 py-1.5 text-sm rounded-lg border", subnetData.isPublic ? "bg-green-50 border-green-200 text-green-700" : "border-gray-200 text-gray-500")}
                >
                  Public
                </button>
                <button
                  onClick={() => setSubnetData({ ...subnetData, isPublic: false })}
                  className={cn("px-3 py-1.5 text-sm rounded-lg border", !subnetData.isPublic ? "bg-gray-100 border-gray-300 text-gray-700" : "border-gray-200 text-gray-500")}
                >
                  Private
                </button>
              </div>
            </div>
            <div className="px-6 py-4 border-t border-gray-200 flex justify-end gap-3">
              <button onClick={() => setShowSubnetForm(false)} className="px-4 py-2 text-sm border border-gray-200 rounded-lg hover:bg-gray-50">
                Batal
              </button>
              <button
                onClick={handleCreateSubnet}
                disabled={!subnetData.name.trim() || !subnetData.cidr.trim()}
                className="px-4 py-2 text-sm bg-aws-orange text-white rounded-lg hover:bg-aws-orange/90 disabled:opacity-50"
              >
                Buat Subnet
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
