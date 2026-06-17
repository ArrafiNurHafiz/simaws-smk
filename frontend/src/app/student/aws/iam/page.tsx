'use client';

import { useState, useEffect } from 'react';
import dynamic from 'next/dynamic';
import { useAuthStore } from '@/stores/authStore';
import {
  Users,
  FolderOpen,
  Shield,
  FlaskConical,
  Plus,
  Trash2,
  Key,
  Copy,
  Check,
  X,
  Loader2,
  UserPlus,
  UserMinus,
} from 'lucide-react';

const API_URL = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:3000';

const MonacoEditor = dynamic(() => import('@monaco-editor/react'), { ssr: false });

type Tab = 'users' | 'groups' | 'policies' | 'simulator';

interface IamUser {
  id: string;
  name: string;
  type: string;
  config: {
    arn: string;
    accessKeys?: { accessKeyId: string; status: string }[];
  };
}

interface IamGroup {
  id: string;
  name: string;
  config: {
    path: string;
    users?: string[];
    policies?: string[];
  };
}

interface IamPolicy {
  id: string;
  name: string;
  config: {
    document: {
      Version: string;
      Statement: {
        Effect: string;
        Action: string[];
        Resource: string[];
      }[];
    };
    type: string;
  };
}

interface AccessKey {
  accessKeyId: string;
  status: string;
  created: string;
}

interface NewKeyResult {
  id: string;
  accessKeyId: string;
  secretAccessKey: string;
  status: string;
}

async function apiFetch(path: string, options?: RequestInit) {
  const token = useAuthStore.getState().token;
  const res = await fetch(`${API_URL}/api/iam${path}`, {
    ...options,
    headers: {
      'Content-Type': 'application/json',
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
      ...options?.headers,
    },
  });
  const json = await res.json();
  if (!res.ok) throw new Error(json.message || 'Request gagal');
  return json.data;
}

function Tabs({ active, onChange }: { active: Tab; onChange: (t: Tab) => void }) {
  const items: { key: Tab; label: string; icon: React.ReactNode }[] = [
    { key: 'users', label: 'Users', icon: <Users className="w-4 h-4" /> },
    { key: 'groups', label: 'Groups', icon: <FolderOpen className="w-4 h-4" /> },
    { key: 'policies', label: 'Policies', icon: <Shield className="w-4 h-4" /> },
    { key: 'simulator', label: 'Policy Simulator', icon: <FlaskConical className="w-4 h-4" /> },
  ];

  return (
    <div className="border-b border-aws-gray-light flex gap-1">
      {items.map((item) => (
        <button
          key={item.key}
          onClick={() => onChange(item.key)}
          className={`flex items-center gap-2 px-4 py-3 text-sm font-medium border-b-2 transition-colors ${
            active === item.key
              ? 'border-aws-orange text-aws-orange'
              : 'border-transparent text-aws-gray hover:text-aws-dark'
          }`}
        >
          {item.icon}
          {item.label}
        </button>
      ))}
    </div>
  );
}

function UsersTab() {
  const [users, setUsers] = useState<IamUser[]>([]);
  const [loading, setLoading] = useState(true);
  const [showCreate, setShowCreate] = useState(false);
  const [newName, setNewName] = useState('');
  const [error, setError] = useState('');
  const [actionLoading, setActionLoading] = useState<string | null>(null);
  const [newKeyResult, setNewKeyResult] = useState<NewKeyResult | null>(null);
  const [copied, setCopied] = useState(false);

  const loadUsers = async () => {
    setLoading(true);
    try {
      const data = await apiFetch('/users');
      setUsers(data);
    } catch (e: unknown) {
      setError(e instanceof Error ? e.message : 'Gagal memuat users');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => { loadUsers(); }, []);

  const handleCreate = async () => {
    if (!newName.trim()) return;
    setActionLoading('create');
    try {
      await apiFetch('/users', { method: 'POST', body: JSON.stringify({ name: newName }) });
      setShowCreate(false);
      setNewName('');
      await loadUsers();
    } catch (e: unknown) {
      setError(e instanceof Error ? e.message : 'Gagal membuat user');
    } finally {
      setActionLoading(null);
    }
  };

  const handleDelete = async (id: string) => {
    if (!confirm('Hapus IAM user ini?')) return;
    setActionLoading(id);
    try {
      await apiFetch(`/users/${id}`, { method: 'DELETE' });
      await loadUsers();
    } catch (e: unknown) {
      setError(e instanceof Error ? e.message : 'Gagal menghapus user');
    } finally {
      setActionLoading(null);
    }
  };

  const handleCreateKey = async (iamUserId: string) => {
    setActionLoading(`key-${iamUserId}`);
    try {
      const result = await apiFetch(`/access-keys/${iamUserId}`, { method: 'POST' });
      setNewKeyResult(result);
      await loadUsers();
    } catch (e: unknown) {
      setError(e instanceof Error ? e.message : 'Gagal membuat access key');
    } finally {
      setActionLoading(null);
    }
  };

  const copyToClipboard = (text: string) => {
    navigator.clipboard.writeText(text);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  if (loading) {
    return (
      <div className="flex items-center justify-center py-20">
        <Loader2 className="w-8 h-8 animate-spin text-aws-orange" />
      </div>
    );
  }

  return (
    <div className="space-y-4">
      {error && (
        <div className="bg-red-50 border border-red-200 text-red-700 px-4 py-3 rounded-lg text-sm flex items-center justify-between">
          <span>{error}</span>
          <button onClick={() => setError('')}><X className="w-4 h-4" /></button>
        </div>
      )}

      {newKeyResult && (
        <div className="bg-green-50 border border-green-200 rounded-lg p-4 space-y-2">
          <div className="flex items-center justify-between">
            <h4 className="font-medium text-green-800">Access Key Berhasil Dibuat</h4>
            <button onClick={() => setNewKeyResult(null)}><X className="w-4 h-4 text-green-600" /></button>
          </div>
          <div className="bg-white rounded p-3 space-y-2 text-sm font-mono">
            <div className="flex items-center justify-between">
              <span className="text-gray-500">Access Key ID:</span>
              <span>{newKeyResult.accessKeyId}</span>
            </div>
            <div className="flex items-center justify-between">
              <span className="text-gray-500">Secret Access Key:</span>
              <div className="flex items-center gap-2">
                <span className="text-green-700">{newKeyResult.secretAccessKey}</span>
                <button onClick={() => copyToClipboard(newKeyResult.secretAccessKey)} className="text-aws-blue hover:text-aws-blue-light">
                  {copied ? <Check className="w-4 h-4" /> : <Copy className="w-4 h-4" />}
                </button>
              </div>
            </div>
          </div>
          <p className="text-xs text-red-600">Simpan secret access key ini! Tidak bisa dilihat lagi nanti.</p>
        </div>
      )}

      <div className="flex items-center justify-between">
        <h3 className="text-lg font-semibold text-aws-dark">IAM Users ({users.length})</h3>
        <button
          onClick={() => setShowCreate(true)}
          className="flex items-center gap-2 px-4 py-2 bg-aws-orange text-white rounded-lg hover:bg-aws-orange-dark transition-colors text-sm font-medium"
        >
          <Plus className="w-4 h-4" /> Buat User
        </button>
      </div>

      {showCreate && (
        <div className="bg-aws-dark text-white rounded-xl p-6 space-y-4">
          <h4 className="font-medium">Buat IAM User Baru</h4>
          <input
            value={newName}
            onChange={(e) => setNewName(e.target.value)}
            placeholder="Nama user"
            className="w-full px-4 py-2 rounded-lg bg-aws-dark-light border border-aws-gray text-white placeholder-gray-400 focus:outline-none focus:border-aws-orange"
            onKeyDown={(e) => e.key === 'Enter' && handleCreate()}
          />
          <div className="flex gap-2">
            <button
              onClick={handleCreate}
              disabled={actionLoading === 'create'}
              className="px-4 py-2 bg-aws-orange text-white rounded-lg hover:bg-aws-orange-dark transition-colors text-sm font-medium disabled:opacity-50"
            >
              {actionLoading === 'create' ? 'Membuat...' : 'Buat'}
            </button>
            <button
              onClick={() => { setShowCreate(false); setNewName(''); }}
              className="px-4 py-2 bg-aws-gray text-white rounded-lg hover:bg-aws-dark-light transition-colors text-sm"
            >
              Batal
            </button>
          </div>
        </div>
      )}

      <div className="bg-white rounded-xl border border-aws-gray-light overflow-hidden">
        <table className="w-full">
          <thead>
            <tr className="bg-gray-50 border-b border-aws-gray-light">
              <th className="text-left px-6 py-3 text-xs font-semibold text-aws-gray uppercase">Nama User</th>
              <th className="text-left px-6 py-3 text-xs font-semibold text-aws-gray uppercase">ARN</th>
              <th className="text-center px-6 py-3 text-xs font-semibold text-aws-gray uppercase">Access Keys</th>
              <th className="text-right px-6 py-3 text-xs font-semibold text-aws-gray uppercase">Aksi</th>
            </tr>
          </thead>
          <tbody>
            {users.length === 0 ? (
              <tr><td colSpan={4} className="px-6 py-12 text-center text-aws-gray">Belum ada IAM user</td></tr>
            ) : (
              users.map((user) => (
                <tr key={user.id} className="border-b border-aws-gray-light hover:bg-gray-50">
                  <td className="px-6 py-4 font-medium text-aws-dark">{user.name}</td>
                  <td className="px-6 py-4 text-sm text-aws-gray font-mono">{user.config.arn}</td>
                  <td className="px-6 py-4 text-center text-sm">
                    <span className="inline-flex items-center gap-1 px-2 py-1 bg-aws-blue/10 text-aws-blue rounded-full text-xs font-medium">
                      <Key className="w-3 h-3" /> {user.config.accessKeys?.length || 0}
                    </span>
                  </td>
                  <td className="px-6 py-4 text-right">
                    <div className="flex items-center justify-end gap-2">
                      <button
                        onClick={() => handleCreateKey(user.id)}
                        disabled={actionLoading === `key-${user.id}`}
                        className="p-2 text-aws-blue hover:bg-aws-blue/10 rounded-lg transition-colors disabled:opacity-50"
                        title="Buat Access Key"
                      >
                        {actionLoading === `key-${user.id}` ? <Loader2 className="w-4 h-4 animate-spin" /> : <Key className="w-4 h-4" />}
                      </button>
                      <button
                        onClick={() => handleDelete(user.id)}
                        disabled={actionLoading === user.id}
                        className="p-2 text-aws-red hover:bg-red-50 rounded-lg transition-colors disabled:opacity-50"
                        title="Hapus User"
                      >
                        {actionLoading === user.id ? <Loader2 className="w-4 h-4 animate-spin" /> : <Trash2 className="w-4 h-4" />}
                      </button>
                    </div>
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}

function GroupsTab() {
  const [groups, setGroups] = useState<IamGroup[]>([]);
  const [users, setUsers] = useState<IamUser[]>([]);
  const [loading, setLoading] = useState(true);
  const [showCreate, setShowCreate] = useState(false);
  const [newName, setNewName] = useState('');
  const [selectedGroup, setSelectedGroup] = useState<string | null>(null);
  const [groupMembers, setGroupMembers] = useState<IamUser[]>([]);
  const [showAddUser, setShowAddUser] = useState(false);
  const [error, setError] = useState('');

  const loadData = async () => {
    setLoading(true);
    try {
      const [g, u] = await Promise.all([apiFetch('/groups'), apiFetch('/users')]);
      setGroups(g);
      setUsers(u);
    } catch (e: unknown) {
      setError(e instanceof Error ? e.message : 'Gagal memuat data');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => { loadData(); }, []);

  const handleCreate = async () => {
    if (!newName.trim()) return;
    try {
      await apiFetch('/groups', { method: 'POST', body: JSON.stringify({ name: newName }) });
      setShowCreate(false);
      setNewName('');
      await loadData();
    } catch (e: unknown) {
      setError(e instanceof Error ? e.message : 'Gagal membuat group');
    }
  };

  const selectGroup = async (groupId: string) => {
    setSelectedGroup(groupId);
    try {
      const members = await apiFetch(`/groups/${groupId}/users`);
      setGroupMembers(members);
      setShowAddUser(false);
    } catch (e: unknown) {
      setError(e instanceof Error ? e.message : 'Gagal memuat anggota group');
    }
  };

  const handleAddUser = async (iamUserId: string) => {
    if (!selectedGroup) return;
    try {
      await apiFetch(`/groups/${selectedGroup}/users`, {
        method: 'POST',
        body: JSON.stringify({ userId: iamUserId }),
      });
      await selectGroup(selectedGroup);
    } catch (e: unknown) {
      setError(e instanceof Error ? e.message : 'Gagal menambah user');
    }
  };

  const handleRemoveUser = async (iamUserId: string) => {
    if (!selectedGroup) return;
    try {
      await apiFetch(`/groups/${selectedGroup}/users/${iamUserId}`, { method: 'DELETE' });
      await selectGroup(selectedGroup);
    } catch (e: unknown) {
      setError(e instanceof Error ? e.message : 'Gagal menghapus user');
    }
  };

  if (loading) {
    return (
      <div className="flex items-center justify-center py-20">
        <Loader2 className="w-8 h-8 animate-spin text-aws-orange" />
      </div>
    );
  }

  const selectedGroupData = groups.find((g) => g.id === selectedGroup);
  const memberIds = new Set(groupMembers.map((m) => m.id));

  return (
    <div className="space-y-4">
      {error && (
        <div className="bg-red-50 border border-red-200 text-red-700 px-4 py-3 rounded-lg text-sm flex items-center justify-between">
          <span>{error}</span>
          <button onClick={() => setError('')}><X className="w-4 h-4" /></button>
        </div>
      )}

      <div className="flex items-center justify-between">
        <h3 className="text-lg font-semibold text-aws-dark">IAM Groups ({groups.length})</h3>
        <button
          onClick={() => setShowCreate(true)}
          className="flex items-center gap-2 px-4 py-2 bg-aws-orange text-white rounded-lg hover:bg-aws-orange-dark transition-colors text-sm font-medium"
        >
          <Plus className="w-4 h-4" /> Buat Group
        </button>
      </div>

      {showCreate && (
        <div className="bg-aws-dark text-white rounded-xl p-6 space-y-4">
          <h4 className="font-medium">Buat Group Baru</h4>
          <input
            value={newName}
            onChange={(e) => setNewName(e.target.value)}
            placeholder="Nama group"
            className="w-full px-4 py-2 rounded-lg bg-aws-dark-light border border-aws-gray text-white placeholder-gray-400 focus:outline-none focus:border-aws-orange"
            onKeyDown={(e) => e.key === 'Enter' && handleCreate()}
          />
          <div className="flex gap-2">
            <button onClick={handleCreate} className="px-4 py-2 bg-aws-orange text-white rounded-lg hover:bg-aws-orange-dark transition-colors text-sm font-medium">Buat</button>
            <button onClick={() => { setShowCreate(false); setNewName(''); }} className="px-4 py-2 bg-aws-gray text-white rounded-lg hover:bg-aws-dark-light transition-colors text-sm">Batal</button>
          </div>
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="bg-white rounded-xl border border-aws-gray-light overflow-hidden">
          <table className="w-full">
            <thead>
              <tr className="bg-gray-50 border-b border-aws-gray-light">
                <th className="text-left px-6 py-3 text-xs font-semibold text-aws-gray uppercase">Nama Group</th>
                <th className="text-center px-6 py-3 text-xs font-semibold text-aws-gray uppercase">Path</th>
              </tr>
            </thead>
            <tbody>
              {groups.length === 0 ? (
                <tr><td colSpan={2} className="px-6 py-12 text-center text-aws-gray">Belum ada group</td></tr>
              ) : (
                groups.map((group) => (
                  <tr
                    key={group.id}
                    onClick={() => selectGroup(group.id)}
                    className={`border-b border-aws-gray-light hover:bg-gray-50 cursor-pointer ${
                      selectedGroup === group.id ? 'bg-aws-orange/5' : ''
                    }`}
                  >
                    <td className="px-6 py-4 font-medium text-aws-dark">{group.name}</td>
                    <td className="px-6 py-4 text-center text-sm font-mono text-aws-gray">{group.config.path}</td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>

        <div className="bg-white rounded-xl border border-aws-gray-light p-6">
          {selectedGroupData ? (
            <div className="space-y-4">
              <div className="flex items-center justify-between">
                <h4 className="font-semibold text-aws-dark">Anggota: {selectedGroupData.name}</h4>
                <button
                  onClick={() => setShowAddUser(!showAddUser)}
                  className="flex items-center gap-1 px-3 py-1.5 text-sm text-aws-blue hover:bg-aws-blue/10 rounded-lg transition-colors"
                >
                  <UserPlus className="w-4 h-4" /> Tambah User
                </button>
              </div>

              {showAddUser && (
                <div className="space-y-2">
                  {users.filter((u) => !memberIds.has(u.id)).length === 0 ? (
                    <p className="text-sm text-aws-gray">Semua user sudah menjadi anggota</p>
                  ) : (
                    users
                      .filter((u) => !memberIds.has(u.id))
                      .map((user) => (
                        <div key={user.id} className="flex items-center justify-between p-2 rounded-lg hover:bg-gray-50">
                          <span className="text-sm font-medium text-aws-dark">{user.name}</span>
                          <button
                            onClick={() => handleAddUser(user.id)}
                            className="text-xs px-2 py-1 bg-aws-green text-white rounded hover:bg-green-600 transition-colors"
                          >
                            + Tambah
                          </button>
                        </div>
                      ))
                  )}
                </div>
              )}

              {groupMembers.length === 0 ? (
                <p className="text-sm text-aws-gray py-8 text-center">Belum ada anggota dalam group ini</p>
              ) : (
                <div className="space-y-2">
                  {groupMembers.map((member) => (
                    <div key={member.id} className="flex items-center justify-between p-3 bg-gray-50 rounded-lg">
                      <div>
                        <p className="font-medium text-aws-dark text-sm">{member.name}</p>
                        <p className="text-xs text-aws-gray font-mono">{member.config.arn}</p>
                      </div>
                      <button
                        onClick={() => handleRemoveUser(member.id)}
                        className="p-1.5 text-aws-red hover:bg-red-50 rounded-lg transition-colors"
                        title="Hapus dari group"
                      >
                        <UserMinus className="w-4 h-4" />
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </div>
          ) : (
            <p className="text-aws-gray text-center py-12">Pilih group untuk melihat anggotanya</p>
          )}
        </div>
      </div>
    </div>
  );
}

function PoliciesTab() {
  const [policies, setPolicies] = useState<IamPolicy[]>([]);
  const [users, setUsers] = useState<IamUser[]>([]);
  const [groups, setGroups] = useState<IamGroup[]>([]);
  const [loading, setLoading] = useState(true);
  const [showCreate, setShowCreate] = useState(false);
  const [isJsonEditor, setIsJsonEditor] = useState(false);
  const [newName, setNewName] = useState('');
  const [newDoc, setNewDoc] = useState(JSON.stringify({
    Version: '2012-10-17',
    Statement: [{
      Effect: 'Allow',
      Action: ['s3:ListBucket'],
      Resource: ['arn:aws:s3:::*'],
    }],
  }, null, 2));
  const [error, setError] = useState('');
  const [attachTargetType, setAttachTargetType] = useState<'user' | 'group'>('user');
  const [attachTargetId, setAttachTargetId] = useState('');
  const [attachPolicyId, setAttachPolicyId] = useState('');
  const [actionLoading, setActionLoading] = useState(false);

  const loadData = async () => {
    setLoading(true);
    try {
      const [p, u, g] = await Promise.all([
        apiFetch('/policies'),
        apiFetch('/users'),
        apiFetch('/groups'),
      ]);
      setPolicies(p);
      setUsers(u);
      setGroups(g);
    } catch (e: unknown) {
      setError(e instanceof Error ? e.message : 'Gagal memuat data');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => { loadData(); }, []);

  const handleCreate = async () => {
    if (!newName.trim()) return;
    setActionLoading(true);
    try {
      let document;
      try { document = JSON.parse(newDoc); }
      catch { setError('Format JSON tidak valid'); setActionLoading(false); return; }

      await apiFetch('/policies', {
        method: 'POST',
        body: JSON.stringify({ name: newName, document }),
      });
      setShowCreate(false);
      setNewName('');
      setNewDoc('');
      await loadData();
    } catch (e: unknown) {
      setError(e instanceof Error ? e.message : 'Gagal membuat policy');
    } finally {
      setActionLoading(false);
    }
  };

  const handleAttach = async () => {
    if (!attachPolicyId || !attachTargetId) return;
    setActionLoading(true);
    try {
      await apiFetch('/policies/attach', {
        method: 'POST',
        body: JSON.stringify({ targetType: attachTargetType, targetId: attachTargetId, policyId: attachPolicyId }),
      });
      setAttachPolicyId('');
      setAttachTargetId('');
      await loadData();
    } catch (e: unknown) {
      setError(e instanceof Error ? e.message : 'Gagal attach policy');
    } finally {
      setActionLoading(false);
    }
  };

  const handleDetach = async (targetType: string, targetId: string, policyId: string) => {
    setActionLoading(true);
    try {
      await apiFetch('/policies/detach', {
        method: 'POST',
        body: JSON.stringify({ targetType, targetId, policyId }),
      });
      await loadData();
    } catch (e: unknown) {
      setError(e instanceof Error ? e.message : 'Gagal detach policy');
    } finally {
      setActionLoading(false);
    }
  };

  if (loading) {
    return (
      <div className="flex items-center justify-center py-20">
        <Loader2 className="w-8 h-8 animate-spin text-aws-orange" />
      </div>
    );
  }

  return (
    <div className="space-y-4">
      {error && (
        <div className="bg-red-50 border border-red-200 text-red-700 px-4 py-3 rounded-lg text-sm flex items-center justify-between">
          <span>{error}</span>
          <button onClick={() => setError('')}><X className="w-4 h-4" /></button>
        </div>
      )}

      <div className="flex items-center justify-between">
        <h3 className="text-lg font-semibold text-aws-dark">Policies ({policies.length})</h3>
        <button
          onClick={() => setShowCreate(true)}
          className="flex items-center gap-2 px-4 py-2 bg-aws-orange text-white rounded-lg hover:bg-aws-orange-dark transition-colors text-sm font-medium"
        >
          <Plus className="w-4 h-4" /> Buat Policy
        </button>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="space-y-4">
          {policies.map((policy) => (
            <div key={policy.id} className="bg-white rounded-xl border border-aws-gray-light p-4 space-y-3">
              <div className="flex items-center justify-between">
                <h4 className="font-semibold text-aws-dark">{policy.name}</h4>
                <span className="text-xs px-2 py-1 bg-purple-100 text-purple-700 rounded-full font-medium">{policy.config.type}</span>
              </div>
              <pre className="bg-gray-50 rounded-lg p-3 text-xs font-mono overflow-x-auto">
                {JSON.stringify(policy.config.document, null, 2)}
              </pre>
              <div className="flex items-center gap-2 text-xs text-aws-gray">
                <Shield className="w-3 h-3" /> {policy.config.document?.Statement?.length ?? 0} statement(s)
              </div>
            </div>
          ))}
          {policies.length === 0 && (
            <p className="text-center text-aws-gray py-12">Belum ada policy</p>
          )}
        </div>

        <div className="space-y-6">
          {showCreate && (
            <div className="bg-white rounded-xl border border-aws-gray-light p-6 space-y-4">
              <h4 className="font-semibold text-aws-dark">Buat Policy Baru</h4>
              <input
                value={newName}
                onChange={(e) => setNewName(e.target.value)}
                placeholder="Nama policy"
                className="w-full px-4 py-2 rounded-lg border border-aws-gray-light text-sm focus:outline-none focus:border-aws-orange"
              />
              <div className="flex gap-2">
                <button
                  onClick={() => setIsJsonEditor(false)}
                  className={`px-3 py-1.5 text-sm rounded-lg ${!isJsonEditor ? 'bg-aws-orange text-white' : 'bg-gray-100 text-aws-gray'}`}
                >
                  Visual Editor
                </button>
                <button
                  onClick={() => setIsJsonEditor(true)}
                  className={`px-3 py-1.5 text-sm rounded-lg ${isJsonEditor ? 'bg-aws-orange text-white' : 'bg-gray-100 text-aws-gray'}`}
                >
                  JSON Editor
                </button>
              </div>

              {isJsonEditor ? (
                <div className="h-64 border border-aws-gray-light rounded-lg overflow-hidden">
                  <MonacoEditor
                    height="100%"
                    defaultLanguage="json"
                    theme="vs-dark"
                    value={newDoc}
                    onChange={(val) => setNewDoc(val || '')}
                    options={{ minimap: { enabled: false }, fontSize: 13 }}
                  />
                </div>
              ) : (
                <div className="space-y-3">
                  <div>
                    <label className="text-xs font-medium text-aws-gray block mb-1">Effect</label>
                    <select
                      value={JSON.parse(newDoc).Statement[0]?.Effect || 'Allow'}
                      onChange={(e) => {
                        try {
                          const doc = JSON.parse(newDoc);
                          doc.Statement[0].Effect = e.target.value;
                          setNewDoc(JSON.stringify(doc, null, 2));
                        } catch {}
                      }}
                      className="w-full px-3 py-2 rounded-lg border border-aws-gray-light text-sm"
                    >
                      <option value="Allow">Allow</option>
                      <option value="Deny">Deny</option>
                    </select>
                  </div>
                  <div>
                    <label className="text-xs font-medium text-aws-gray block mb-1">Action (pisahkan dengan koma)</label>
                    <input
                      value={(JSON.parse(newDoc).Statement[0]?.Action || []).join(', ')}
                      onChange={(e) => {
                        try {
                          const doc = JSON.parse(newDoc);
                          doc.Statement[0].Action = e.target.value.split(',').map((s: string) => s.trim()).filter(Boolean);
                          setNewDoc(JSON.stringify(doc, null, 2));
                        } catch {}
                      }}
                      placeholder="s3:ListBucket, s3:GetObject"
                      className="w-full px-3 py-2 rounded-lg border border-aws-gray-light text-sm"
                    />
                  </div>
                  <div>
                    <label className="text-xs font-medium text-aws-gray block mb-1">Resource (pisahkan dengan koma)</label>
                    <input
                      value={(JSON.parse(newDoc).Statement[0]?.Resource || []).join(', ')}
                      onChange={(e) => {
                        try {
                          const doc = JSON.parse(newDoc);
                          doc.Statement[0].Resource = e.target.value.split(',').map((s: string) => s.trim()).filter(Boolean);
                          setNewDoc(JSON.stringify(doc, null, 2));
                        } catch {}
                      }}
                      placeholder="arn:aws:s3:::*"
                      className="w-full px-3 py-2 rounded-lg border border-aws-gray-light text-sm"
                    />
                  </div>
                </div>
              )}

              <button
                onClick={handleCreate}
                disabled={actionLoading}
                className="w-full px-4 py-2 bg-aws-orange text-white rounded-lg hover:bg-aws-orange-dark transition-colors text-sm font-medium disabled:opacity-50"
              >
                {actionLoading ? 'Membuat...' : 'Buat Policy'}
              </button>
            </div>
          )}

          <div className="bg-white rounded-xl border border-aws-gray-light p-6 space-y-4">
            <h4 className="font-semibold text-aws-dark">Attach Policy</h4>
            <div className="grid grid-cols-3 gap-3">
              <select
                value={attachTargetType}
                onChange={(e) => { setAttachTargetType(e.target.value as 'user' | 'group'); setAttachTargetId(''); }}
                className="px-3 py-2 rounded-lg border border-aws-gray-light text-sm"
              >
                <option value="user">User</option>
                <option value="group">Group</option>
              </select>
              <select
                value={attachTargetId}
                onChange={(e) => setAttachTargetId(e.target.value)}
                className="px-3 py-2 rounded-lg border border-aws-gray-light text-sm"
              >
                <option value="">Pilih target</option>
                {(attachTargetType === 'user' ? users : groups).map((t) => (
                  <option key={t.id} value={t.id}>{t.name}</option>
                ))}
              </select>
              <select
                value={attachPolicyId}
                onChange={(e) => setAttachPolicyId(e.target.value)}
                className="px-3 py-2 rounded-lg border border-aws-gray-light text-sm"
              >
                <option value="">Pilih policy</option>
                {policies.map((p) => (
                  <option key={p.id} value={p.id}>{p.name}</option>
                ))}
              </select>
            </div>
            <button
              onClick={handleAttach}
              disabled={actionLoading || !attachPolicyId || !attachTargetId}
              className="w-full px-4 py-2 bg-aws-blue text-white rounded-lg hover:bg-aws-blue-light transition-colors text-sm font-medium disabled:opacity-50"
            >
              {actionLoading ? 'Memproses...' : 'Attach Policy'}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}

function SimulatorTab() {
  const [policies, setPolicies] = useState<IamPolicy[]>([]);
  const [loading, setLoading] = useState(true);
  const [selectedPolicy, setSelectedPolicy] = useState('');
  const [action, setAction] = useState('');
  const [resource, setResource] = useState('');
  const [result, setResult] = useState<{ result: string } | null>(null);
  const [error, setError] = useState('');
  const [simulating, setSimulating] = useState(false);

  const serviceActions: Record<string, string[]> = {
    s3: ['s3:ListBucket', 's3:GetObject', 's3:PutObject', 's3:DeleteObject', 's3:CreateBucket', 's3:DeleteBucket'],
    ec2: ['ec2:DescribeInstances', 'ec2:RunInstances', 'ec2:StopInstances', 'ec2:TerminateInstances', 'ec2:StartInstances'],
    iam: ['iam:CreateUser', 'iam:DeleteUser', 'iam:ListUsers', 'iam:CreatePolicy', 'iam:AttachPolicy'],
    lambda: ['lambda:CreateFunction', 'lambda:InvokeFunction', 'lambda:DeleteFunction', 'lambda:ListFunctions'],
  };

  useEffect(() => {
    const load = async () => {
      setLoading(true);
      try {
        const data = await apiFetch('/policies');
        setPolicies(data);
      } catch (e: unknown) {
        setError(e instanceof Error ? e.message : 'Gagal memuat policies');
      } finally {
        setLoading(false);
      }
    };
    load();
  }, []);

  const handleSimulate = async () => {
    if (!selectedPolicy || !action || !resource) return;
    setSimulating(true);
    setError('');
    try {
      const data = await apiFetch('/simulate', {
        method: 'POST',
        body: JSON.stringify({ policyId: selectedPolicy, action, resource }),
      });
      setResult(data);
    } catch (e: unknown) {
      setError(e instanceof Error ? e.message : 'Simulasi gagal');
    } finally {
      setSimulating(false);
    }
  };

  const resultColors: Record<string, string> = {
    Allow: 'text-aws-green bg-green-50 border-green-200',
    Deny: 'text-aws-red bg-red-50 border-red-200',
    ImplicitDeny: 'text-aws-gray bg-gray-50 border-gray-200',
  };

  if (loading) {
    return (
      <div className="flex items-center justify-center py-20">
        <Loader2 className="w-8 h-8 animate-spin text-aws-orange" />
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {error && (
        <div className="bg-red-50 border border-red-200 text-red-700 px-4 py-3 rounded-lg text-sm flex items-center justify-between">
          <span>{error}</span>
          <button onClick={() => setError('')}><X className="w-4 h-4" /></button>
        </div>
      )}

      <div className="bg-white rounded-xl border border-aws-gray-light p-6 space-y-4">
        <h3 className="font-semibold text-aws-dark">Policy Simulator</h3>
        <p className="text-sm text-aws-gray">Simulasikan apakah suatu tindakan diizinkan atau ditolak oleh sebuah policy.</p>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          <div>
            <label className="block text-xs font-medium text-aws-gray mb-1">Pilih Policy</label>
            <select
              value={selectedPolicy}
              onChange={(e) => setSelectedPolicy(e.target.value)}
              className="w-full px-3 py-2 rounded-lg border border-aws-gray-light text-sm"
            >
              <option value="">-- Pilih Policy --</option>
              {policies.map((p) => (
                <option key={p.id} value={p.id}>{p.name}</option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-xs font-medium text-aws-gray mb-1">Action</label>
            <div className="flex gap-2">
              <select
                value={action.split(':')[0] || ''}
                onChange={(e) => {
                  const svc = e.target.value;
                  if (svc && serviceActions[svc]) {
                    setAction(serviceActions[svc][0]);
                  } else {
                    setAction('');
                  }
                }}
                className="w-1/3 px-3 py-2 rounded-lg border border-aws-gray-light text-sm"
              >
                <option value="">Service</option>
                {Object.keys(serviceActions).map((s) => (
                  <option key={s} value={s}>{s}</option>
                ))}
              </select>
              <input
                value={action}
                onChange={(e) => setAction(e.target.value)}
                placeholder="s3:ListBucket"
                className="flex-1 px-3 py-2 rounded-lg border border-aws-gray-light text-sm font-mono"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium text-aws-gray mb-1">Resource ARN</label>
            <input
              value={resource}
              onChange={(e) => setResource(e.target.value)}
              placeholder="arn:aws:s3:::bucket-saya"
              className="w-full px-3 py-2 rounded-lg border border-aws-gray-light text-sm font-mono"
            />
          </div>
        </div>

        <button
          onClick={handleSimulate}
          disabled={simulating || !selectedPolicy || !action || !resource}
          className="flex items-center gap-2 px-6 py-2.5 bg-aws-orange text-white rounded-lg hover:bg-aws-orange-dark transition-colors text-sm font-medium disabled:opacity-50"
        >
          {simulating ? <Loader2 className="w-4 h-4 animate-spin" /> : <FlaskConical className="w-4 h-4" />}
          {simulating ? 'Mensimulasikan...' : 'Simulate'}
        </button>
      </div>

      {result && (
        <div className={`rounded-xl border p-6 ${resultColors[result.result] || 'border-gray-200'}`}>
          <div className="flex items-center gap-3">
            <div className={`text-2xl font-bold ${result.result === 'Allow' ? 'text-aws-green' : result.result === 'Deny' ? 'text-aws-red' : 'text-aws-gray'}`}>
              {result.result}
            </div>
            <div className="text-sm">
              {result.result === 'Allow' && 'Tindakan ini diizinkan oleh policy'}
              {result.result === 'Deny' && 'Tindakan ini secara eksplisit ditolak oleh policy'}
              {result.result === 'ImplicitDeny' && 'Tidak ada statement yang secara eksplisit mengizinkan tindakan ini (implicit deny)'}
            </div>
          </div>
          <div className="mt-3 text-xs text-aws-gray">
            <p>Action: <span className="font-mono">{action}</span></p>
            <p>Resource: <span className="font-mono">{resource}</span></p>
          </div>
        </div>
      )}
    </div>
  );
}

export default function IamDashboard() {
  const [activeTab, setActiveTab] = useState<Tab>('users');
  const { user } = useAuthStore();

  if (!user) {
    return (
      <div className="flex items-center justify-center min-h-[60vh]">
        <Loader2 className="w-8 h-8 animate-spin text-aws-orange" />
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-gray-50">
      <div className="bg-gradient-to-r from-aws-dark to-aws-dark-light text-white">
        <div className="max-w-7xl mx-auto px-6 py-6">
          <div className="flex items-center gap-3 mb-1">
            <Shield className="w-7 h-7 text-aws-orange" />
            <h1 className="text-2xl font-bold">IAM Management</h1>
          </div>
          <p className="text-gray-400 text-sm ml-10">
            Kelola users, groups, policies, dan simulasikan izin akses
          </p>
        </div>
      </div>

      <div className="max-w-7xl mx-auto px-6 -mt-0">
        <Tabs active={activeTab} onChange={setActiveTab} />
      </div>

      <div className="max-w-7xl mx-auto px-6 py-6">
        {activeTab === 'users' && <UsersTab />}
        {activeTab === 'groups' && <GroupsTab />}
        {activeTab === 'policies' && <PoliciesTab />}
        {activeTab === 'simulator' && <SimulatorTab />}
      </div>
    </div>
  );
}
