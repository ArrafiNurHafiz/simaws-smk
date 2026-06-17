"use client";

import { useEffect, useState, useCallback } from "react";
import { Toast, type ToastType } from "@/components/shared/Toast";
import { cn, getAuthToken } from "@/lib/utils";
import {
  MessageSquare,
  Plus,
  RefreshCw,
  Loader2,
  Trash2,
  X,
  Send,
  Inbox,
  Layers,
  Bell,
  Eye,
} from "lucide-react";

interface Queue {
  id: string;
  queueUrl: string;
  queueName: string;
  isFifo: boolean;
  createdAt: string;
}

interface Topic {
  id: string;
  topicArn: string;
  topicName: string;
  subscriptionCount: number;
  createdAt: string;
}

const API_URL = process.env.NEXT_PUBLIC_API_URL || "http://localhost:3000";

async function apiFetch(path: string, options: RequestInit = {}): Promise<any> {
  const token = getAuthToken();
  const headers: Record<string, string> = { "Content-Type": "application/json" };
  if (token) headers["Authorization"] = `Bearer ${token}`;
  const res = await fetch(`${API_URL}/api${path}`, { ...options, headers, credentials: "include" });
  return res.json();
}

export default function SqsPage() {
  const [activeTab, setActiveTab] = useState<"queues" | "topics">("queues");
  const [toast, setToast] = useState<{ message: string; type: ToastType } | null>(null);

  const [queues, setQueues] = useState<Queue[]>([]);
  const [loadingQueues, setLoadingQueues] = useState(true);
  const [showQueueForm, setShowQueueForm] = useState(false);
  const [queueForm, setQueueForm] = useState({ name: "", isFifo: false });
  const [selectedQueue, setSelectedQueue] = useState<Queue | null>(null);
  const [messages, setMessages] = useState<any[]>([]);
  const [sendBody, setSendBody] = useState("");
  const [queueAttributes, setQueueAttributes] = useState<any>(null);
  const [showAttributes, setShowAttributes] = useState(false);

  const [topics, setTopics] = useState<Topic[]>([]);
  const [loadingTopics, setLoadingTopics] = useState(true);
  const [showTopicForm, setShowTopicForm] = useState(false);
  const [topicForm, setTopicForm] = useState({ name: "" });
  const [selectedTopic, setSelectedTopic] = useState<Topic | null>(null);
  const [topicMessage, setTopicMessage] = useState("");
  const [subscriptions, setSubscriptions] = useState<any[]>([]);
  const [showSubForm, setShowSubForm] = useState(false);
  const [subForm, setSubForm] = useState({ protocol: "email", endpoint: "" });

  const showNotif = useCallback((message: string, type: ToastType = "info") => setToast({ message, type }), []);

  async function fetchQueues() {
    setLoadingQueues(true);
    try {
      const json = await apiFetch("/sqs/queues");
      if (json.success) setQueues(json.data.queues);
    } catch { showNotif("Gagal memuat queues", "error"); }
    finally { setLoadingQueues(false); }
  }

  async function fetchTopics() {
    setLoadingTopics(true);
    try {
      const json = await apiFetch("/sqs/topics");
      if (json.success) setTopics(json.data.topics);
    } catch { showNotif("Gagal memuat topics", "error"); }
    finally { setLoadingTopics(false); }
  }

  useEffect(() => { fetchQueues(); fetchTopics(); }, []);

  async function handleCreateQueue() {
    const json = await apiFetch("/sqs/queues", {
      method: "POST",
      body: JSON.stringify(queueForm),
    });
    if (json.success) {
      showNotif("Queue berhasil dibuat", "success");
      setShowQueueForm(false);
      setQueueForm({ name: "", isFifo: false });
      fetchQueues();
    } else {
      showNotif(json.message || "Gagal", "error");
    }
  }

  async function handleDeleteQueue(id: string) {
    const json = await apiFetch(`/sqs/queues/${id}`, { method: "DELETE" });
    if (json.success) {
      showNotif("Queue berhasil dihapus", "success");
      if (selectedQueue?.id === id) { setSelectedQueue(null); setMessages([]); }
      fetchQueues();
    }
  }

  async function handleSendMessage() {
    if (!selectedQueue || !sendBody.trim()) return;
    const json = await apiFetch(`/sqs/queues/${selectedQueue.id}/send`, {
      method: "POST",
      body: JSON.stringify({ body: sendBody }),
    });
    if (json.success) {
      showNotif("Message berhasil dikirim", "success");
      setSendBody("");
    } else {
      showNotif(json.message || "Gagal", "error");
    }
  }

  async function handleReceiveMessages() {
    if (!selectedQueue) return;
    const json = await apiFetch(`/sqs/queues/${selectedQueue.id}/receive`, {
      method: "POST",
      body: JSON.stringify({ maxMessages: 10, waitTime: 2 }),
    });
    if (json.success) {
      setMessages(json.data.messages);
    }
  }

  async function handleDeleteMessage(receiptHandle: string) {
    if (!selectedQueue) return;
    const json = await apiFetch(`/sqs/queues/${selectedQueue.id}/delete-message`, {
      method: "POST",
      body: JSON.stringify({ receiptHandle }),
    });
    if (json.success) {
      showNotif("Message berhasil dihapus", "success");
      handleReceiveMessages();
    }
  }

  async function handlePurgeQueue() {
    if (!selectedQueue) return;
    const json = await apiFetch(`/sqs/queues/${selectedQueue.id}/purge`, { method: "POST" });
    if (json.success) {
      showNotif("Queue dibersihkan", "success");
      setMessages([]);
    }
  }

  async function handleViewAttributes() {
    if (!selectedQueue) return;
    const json = await apiFetch(`/sqs/queues/${selectedQueue.id}/attributes`);
    if (json.success) {
      setQueueAttributes(json.data.attributes);
      setShowAttributes(true);
    }
  }

  async function handleCreateTopic() {
    const json = await apiFetch("/sqs/topics", {
      method: "POST",
      body: JSON.stringify(topicForm),
    });
    if (json.success) {
      showNotif("Topic berhasil dibuat", "success");
      setShowTopicForm(false);
      setTopicForm({ name: "" });
      fetchTopics();
    } else {
      showNotif(json.message || "Gagal", "error");
    }
  }

  async function handlePublishTopic() {
    if (!selectedTopic || !topicMessage.trim()) return;
    const json = await apiFetch(`/sqs/topics/${encodeURIComponent(selectedTopic.topicArn)}/publish`, {
      method: "POST",
      body: JSON.stringify({ message: topicMessage }),
    });
    if (json.success) {
      showNotif("Message berhasil dipublish", "success");
      setTopicMessage("");
    } else {
      showNotif(json.message || "Gagal", "error");
    }
  }

  async function handleSubscribe() {
    if (!selectedTopic) return;
    const json = await apiFetch(`/sqs/topics/${encodeURIComponent(selectedTopic.topicArn)}/subscribe`, {
      method: "POST",
      body: JSON.stringify(subForm),
    });
    if (json.success) {
      showNotif("Subscribe berhasil", "success");
      setShowSubForm(false);
      setSubForm({ protocol: "email", endpoint: "" });
      loadSubscriptions();
    } else {
      showNotif(json.message || "Gagal", "error");
    }
  }

  async function loadSubscriptions() {
    if (!selectedTopic) return;
    try {
      const json = await apiFetch(`/sqs/topics/${encodeURIComponent(selectedTopic.topicArn)}/subscriptions`);
      if (json.success) setSubscriptions(json.data.subscriptions);
    } catch {}
  }

  async function handleUnsubscribe(subArn: string) {
    if (!selectedTopic) return;
    const json = await apiFetch(`/sqs/topics/${encodeURIComponent(selectedTopic.topicArn)}/subscriptions/${encodeURIComponent(subArn)}`, { method: "DELETE" });
    if (json.success) {
      showNotif("Unsubscribe berhasil", "success");
      loadSubscriptions();
    }
  }

  useEffect(() => { if (selectedTopic) loadSubscriptions(); }, [selectedTopic]);

  return (
    <div className="min-h-screen bg-gray-50">
      {toast && <Toast message={toast.message} type={toast.type} onClose={() => setToast(null)} />}

      <header className="bg-white border-b border-gray-200 px-6 py-4">
        <div className="flex items-center gap-3">
          <MessageSquare className="w-6 h-6 text-aws-orange" />
          <h1 className="text-xl font-bold text-gray-900">SQS/SNS Dashboard</h1>
        </div>
      </header>

      <div className="border-b border-gray-200 bg-white px-6">
        <div className="flex">
          <button onClick={() => setActiveTab("queues")} className={cn("flex items-center gap-2 px-5 py-3 text-sm font-medium border-b-2 transition-colors", activeTab === "queues" ? "border-aws-orange text-aws-orange" : "border-transparent text-gray-500 hover:text-gray-700")}>
            <Layers className="w-4 h-4" /> Queues
          </button>
          <button onClick={() => setActiveTab("topics")} className={cn("flex items-center gap-2 px-5 py-3 text-sm font-medium border-b-2 transition-colors", activeTab === "topics" ? "border-aws-orange text-aws-orange" : "border-transparent text-gray-500 hover:text-gray-700")}>
            <Bell className="w-4 h-4" /> Topics
          </button>
        </div>
      </div>

      <div className="p-6">
        {activeTab === "queues" && (
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
            <div className="lg:col-span-1">
              <div className="flex items-center justify-between mb-4">
                <h2 className="text-lg font-semibold text-gray-900">Queues</h2>
                <div className="flex items-center gap-2">
                  <button onClick={fetchQueues} className="p-2 rounded-lg hover:bg-gray-100 text-gray-500"><RefreshCw className="w-4 h-4" /></button>
                  <button onClick={() => setShowQueueForm(true)} className="flex items-center gap-1 px-3 py-1.5 bg-aws-orange text-white rounded-lg hover:bg-aws-orange/90 text-xs"><Plus className="w-3 h-3" /> Buat</button>
                </div>
              </div>
              <div className="bg-white rounded-xl border border-gray-200 overflow-hidden">
                {loadingQueues ? (
                  <div className="flex items-center justify-center py-12"><Loader2 className="w-6 h-6 animate-spin text-gray-400" /></div>
                ) : queues.length === 0 ? (
                  <div className="text-center py-12 text-gray-400 text-sm">Belum ada queue</div>
                ) : (
                  <div className="divide-y divide-gray-100">
                    {queues.map((q) => (
                      <button
                        key={q.id}
                        onClick={() => { setSelectedQueue(q); setMessages([]); }}
                        className={cn("w-full text-left px-4 py-3 hover:bg-gray-50 transition-colors", selectedQueue?.id === q.id && "bg-aws-orange/5")}
                      >
                        <div className="flex items-center gap-2">
                          <Layers className="w-4 h-4 text-gray-400" />
                          <div className="flex-1 min-w-0">
                            <p className="text-sm font-medium text-gray-900 truncate">{q.queueName}</p>
                          </div>
                          {q.isFifo && <span className="text-xs bg-blue-100 text-blue-700 px-1.5 py-0.5 rounded">FIFO</span>}
                        </div>
                      </button>
                    ))}
                  </div>
                )}
              </div>
            </div>

            <div className="lg:col-span-2">
              {selectedQueue ? (
                <div>
                  <div className="bg-white rounded-xl border border-gray-200 p-4 mb-4">
                    <div className="flex items-center justify-between mb-3">
                      <div>
                        <h3 className="font-semibold text-gray-900">{selectedQueue.queueName}</h3>
                        <p className="text-xs text-gray-500 font-mono break-all">{selectedQueue.queueUrl}</p>
                      </div>
                      <div className="flex items-center gap-1">
                        <button onClick={handleReceiveMessages} className="flex items-center gap-1 px-3 py-1.5 text-xs border border-gray-200 rounded-lg hover:bg-gray-50"><Inbox className="w-3 h-3" /> Receive</button>
                        <button onClick={handleViewAttributes} className="flex items-center gap-1 px-3 py-1.5 text-xs border border-gray-200 rounded-lg hover:bg-gray-50"><Eye className="w-3 h-3" /> Attributes</button>
                        <button onClick={handlePurgeQueue} className="p-1.5 rounded hover:bg-yellow-100 text-yellow-600"><Trash2 className="w-3.5 h-3.5" /></button>
                        <button onClick={() => handleDeleteQueue(selectedQueue.id)} className="p-1.5 rounded hover:bg-red-100 text-red-600"><Trash2 className="w-3.5 h-3.5" /></button>
                      </div>
                    </div>

                    <div className="flex gap-3">
                      <input
                        type="text"
                        placeholder="Ketik message..."
                        value={sendBody}
                        onChange={(e) => setSendBody(e.target.value)}
                        className="flex-1 px-4 py-2 border border-gray-200 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-aws-orange/20"
                      />
                      <button onClick={handleSendMessage} disabled={!sendBody.trim()} className="flex items-center gap-2 px-4 py-2 bg-aws-orange text-white rounded-lg hover:bg-aws-orange/90 disabled:opacity-50 text-sm">
                        <Send className="w-4 h-4" /> Send
                      </button>
                    </div>
                  </div>

                  <div className="bg-white rounded-xl border border-gray-200">
                    <div className="px-4 py-3 border-b border-gray-200">
                      <h3 className="text-sm font-semibold text-gray-900">Messages ({messages.length})</h3>
                    </div>
                    {messages.length === 0 ? (
                      <div className="text-center py-8 text-sm text-gray-400">Klik Receive untuk mengambil messages</div>
                    ) : (
                      <div className="divide-y divide-gray-100">
                        {messages.map((msg: any, i: number) => (
                          <div key={i} className="px-4 py-3">
                            <div className="flex items-start justify-between">
                              <div className="flex-1">
                                <p className="text-xs text-gray-500 font-mono mb-1">ID: {msg.messageId}</p>
                                <pre className="text-sm text-gray-700 whitespace-pre-wrap bg-gray-50 p-2 rounded">{msg.body}</pre>
                              </div>
                              <button
                                onClick={() => handleDeleteMessage(msg.receiptHandle)}
                                className="p-1 rounded hover:bg-red-100 text-red-500 ml-2 flex-shrink-0"
                              >
                                <Trash2 className="w-3 h-3" />
                              </button>
                            </div>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                </div>
              ) : (
                <div className="flex items-center justify-center h-64">
                  <div className="text-center">
                    <Layers className="w-16 h-16 text-gray-200 mx-auto mb-3" />
                    <p className="text-gray-500">Pilih queue untuk melihat detail</p>
                  </div>
                </div>
              )}
            </div>
          </div>
        )}

        {activeTab === "topics" && (
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
            <div className="lg:col-span-1">
              <div className="flex items-center justify-between mb-4">
                <h2 className="text-lg font-semibold text-gray-900">Topics</h2>
                <div className="flex items-center gap-2">
                  <button onClick={fetchTopics} className="p-2 rounded-lg hover:bg-gray-100 text-gray-500"><RefreshCw className="w-4 h-4" /></button>
                  <button onClick={() => setShowTopicForm(true)} className="flex items-center gap-1 px-3 py-1.5 bg-aws-orange text-white rounded-lg hover:bg-aws-orange/90 text-xs"><Plus className="w-3 h-3" /> Buat</button>
                </div>
              </div>
              <div className="bg-white rounded-xl border border-gray-200 overflow-hidden">
                {loadingTopics ? (
                  <div className="flex items-center justify-center py-12"><Loader2 className="w-6 h-6 animate-spin text-gray-400" /></div>
                ) : topics.length === 0 ? (
                  <div className="text-center py-12 text-gray-400 text-sm">Belum ada topic</div>
                ) : (
                  <div className="divide-y divide-gray-100">
                    {topics.map((t) => (
                      <button
                        key={t.id}
                        onClick={() => { setSelectedTopic(t); setSubscriptions([]); }}
                        className={cn("w-full text-left px-4 py-3 hover:bg-gray-50 transition-colors", selectedTopic?.id === t.id && "bg-aws-orange/5")}
                      >
                        <div className="flex items-center gap-2">
                          <Bell className="w-4 h-4 text-gray-400" />
                          <div className="flex-1 min-w-0">
                            <p className="text-sm font-medium text-gray-900 truncate">{t.topicName}</p>
                            <p className="text-xs text-gray-500">{t.subscriptionCount} subscriptions</p>
                          </div>
                        </div>
                      </button>
                    ))}
                  </div>
                )}
              </div>
            </div>

            <div className="lg:col-span-2">
              {selectedTopic ? (
                <div>
                  <div className="bg-white rounded-xl border border-gray-200 p-4 mb-4">
                    <h3 className="font-semibold text-gray-900 mb-1">{selectedTopic.topicName}</h3>
                    <p className="text-xs text-gray-500 font-mono break-all mb-3">{selectedTopic.topicArn}</p>

                    <div className="flex gap-3">
                      <input
                        type="text"
                        placeholder="Ketik message untuk publish..."
                        value={topicMessage}
                        onChange={(e) => setTopicMessage(e.target.value)}
                        className="flex-1 px-4 py-2 border border-gray-200 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-aws-orange/20"
                      />
                      <button onClick={handlePublishTopic} disabled={!topicMessage.trim()} className="flex items-center gap-2 px-4 py-2 bg-aws-orange text-white rounded-lg hover:bg-aws-orange/90 disabled:opacity-50 text-sm">
                        <Send className="w-4 h-4" /> Publish
                      </button>
                    </div>
                  </div>

                  <div className="bg-white rounded-xl border border-gray-200">
                    <div className="px-4 py-3 border-b border-gray-200 flex items-center justify-between">
                      <h3 className="text-sm font-semibold text-gray-900">Subscriptions ({subscriptions.length})</h3>
                      <button onClick={() => setShowSubForm(true)} className="flex items-center gap-1 px-3 py-1.5 text-xs bg-aws-orange text-white rounded-lg hover:bg-aws-orange/90">
                        <Plus className="w-3 h-3" /> Subscribe
                      </button>
                    </div>
                    {subscriptions.length === 0 ? (
                      <div className="text-center py-8 text-sm text-gray-400">Belum ada subscription</div>
                    ) : (
                      <div className="divide-y divide-gray-100">
                        {subscriptions.map((sub: any, i: number) => (
                          <div key={i} className="px-4 py-3 flex items-center justify-between">
                            <div>
                              <p className="text-sm font-medium text-gray-900">{sub.protocol}</p>
                              <p className="text-xs text-gray-500">{sub.endpoint}</p>
                              <p className="text-xs text-gray-400 font-mono">{sub.subscriptionArn}</p>
                            </div>
                            <button onClick={() => handleUnsubscribe(sub.subscriptionArn)} className="p-1 rounded hover:bg-red-100 text-red-500">
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                </div>
              ) : (
                <div className="flex items-center justify-center h-64">
                  <div className="text-center">
                    <Bell className="w-16 h-16 text-gray-200 mx-auto mb-3" />
                    <p className="text-gray-500">Pilih topic untuk melihat detail</p>
                  </div>
                </div>
              )}
            </div>
          </div>
        )}
      </div>

      {showQueueForm && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40">
          <div className="bg-white rounded-xl w-full max-w-md shadow-xl">
            <div className="flex items-center justify-between px-6 py-4 border-b border-gray-200">
              <h3 className="text-lg font-semibold">Buat Queue</h3>
              <button onClick={() => setShowQueueForm(false)} className="p-1 rounded hover:bg-gray-100"><X className="w-5 h-5" /></button>
            </div>
            <div className="px-6 py-4 space-y-4">
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">Nama Queue</label>
                <input type="text" value={queueForm.name} onChange={(e) => setQueueForm({ ...queueForm, name: e.target.value })} className="w-full px-4 py-2.5 border border-gray-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-aws-orange/20" />
              </div>
              <label className="flex items-center gap-2">
                <input type="checkbox" checked={queueForm.isFifo} onChange={(e) => setQueueForm({ ...queueForm, isFifo: e.target.checked })} className="rounded" />
                <span className="text-sm text-gray-700">FIFO Queue</span>
              </label>
            </div>
            <div className="px-6 py-4 border-t border-gray-200 flex justify-end gap-3">
              <button onClick={() => setShowQueueForm(false)} className="px-4 py-2 text-sm border border-gray-200 rounded-lg hover:bg-gray-50">Batal</button>
              <button onClick={handleCreateQueue} disabled={!queueForm.name.trim()} className="px-4 py-2 text-sm bg-aws-orange text-white rounded-lg hover:bg-aws-orange/90 disabled:opacity-50">Buat</button>
            </div>
          </div>
        </div>
      )}

      {showTopicForm && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40">
          <div className="bg-white rounded-xl w-full max-w-md shadow-xl">
            <div className="flex items-center justify-between px-6 py-4 border-b border-gray-200">
              <h3 className="text-lg font-semibold">Buat Topic</h3>
              <button onClick={() => setShowTopicForm(false)} className="p-1 rounded hover:bg-gray-100"><X className="w-5 h-5" /></button>
            </div>
            <div className="px-6 py-4">
              <label className="block text-sm font-medium text-gray-700 mb-1">Nama Topic</label>
              <input type="text" value={topicForm.name} onChange={(e) => setTopicForm({ ...topicForm, name: e.target.value })} className="w-full px-4 py-2.5 border border-gray-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-aws-orange/20" />
            </div>
            <div className="px-6 py-4 border-t border-gray-200 flex justify-end gap-3">
              <button onClick={() => setShowTopicForm(false)} className="px-4 py-2 text-sm border border-gray-200 rounded-lg hover:bg-gray-50">Batal</button>
              <button onClick={handleCreateTopic} disabled={!topicForm.name.trim()} className="px-4 py-2 text-sm bg-aws-orange text-white rounded-lg hover:bg-aws-orange/90 disabled:opacity-50">Buat</button>
            </div>
          </div>
        </div>
      )}

      {showSubForm && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40">
          <div className="bg-white rounded-xl w-full max-w-md shadow-xl">
            <div className="flex items-center justify-between px-6 py-4 border-b border-gray-200">
              <h3 className="text-lg font-semibold">Subscribe ke Topic</h3>
              <button onClick={() => setShowSubForm(false)} className="p-1 rounded hover:bg-gray-100"><X className="w-5 h-5" /></button>
            </div>
            <div className="px-6 py-4 space-y-4">
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">Protocol</label>
                <select value={subForm.protocol} onChange={(e) => setSubForm({ ...subForm, protocol: e.target.value })} className="w-full px-4 py-2.5 border border-gray-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-aws-orange/20">
                  <option value="email">Email</option>
                  <option value="sms">SMS</option>
                  <option value="http">HTTP</option>
                  <option value="sqs">SQS</option>
                  <option value="lambda">Lambda</option>
                </select>
              </div>
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">Endpoint</label>
                <input type="text" placeholder="user@example.com" value={subForm.endpoint} onChange={(e) => setSubForm({ ...subForm, endpoint: e.target.value })} className="w-full px-4 py-2.5 border border-gray-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-aws-orange/20" />
              </div>
            </div>
            <div className="px-6 py-4 border-t border-gray-200 flex justify-end gap-3">
              <button onClick={() => setShowSubForm(false)} className="px-4 py-2 text-sm border border-gray-200 rounded-lg hover:bg-gray-50">Batal</button>
              <button onClick={handleSubscribe} disabled={!subForm.endpoint.trim()} className="px-4 py-2 text-sm bg-aws-orange text-white rounded-lg hover:bg-aws-orange/90 disabled:opacity-50">Subscribe</button>
            </div>
          </div>
        </div>
      )}

      {showAttributes && queueAttributes && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40">
          <div className="bg-white rounded-xl w-full max-w-lg shadow-xl">
            <div className="flex items-center justify-between px-6 py-4 border-b border-gray-200">
              <h3 className="text-lg font-semibold">Queue Attributes</h3>
              <button onClick={() => setShowAttributes(false)} className="p-1 rounded hover:bg-gray-100"><X className="w-5 h-5" /></button>
            </div>
            <div className="px-6 py-4">
              <div className="space-y-2">
                {Object.entries(queueAttributes).map(([key, val]) => (
                  <div key={key} className="flex items-center justify-between text-sm py-1 border-b border-gray-50">
                    <span className="text-gray-500 font-medium">{key}</span>
                    <span className="text-gray-900 font-mono text-xs">{String(val)}</span>
                  </div>
                ))}
              </div>
            </div>
            <div className="px-6 py-4 border-t border-gray-200 flex justify-end">
              <button onClick={() => setShowAttributes(false)} className="px-4 py-2 text-sm border border-gray-200 rounded-lg hover:bg-gray-50">Tutup</button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
