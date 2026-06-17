"use client";

import { useEffect, useState, useCallback, useRef } from "react";
import { useAwsStore } from "@/stores/awsStore";
import { Toast, type ToastType } from "@/components/shared/Toast";
import { cn, getAuthToken } from "@/lib/utils";
import {
  Folder,
  File,
  Upload,
  Trash2,
  Download,
  Edit3,
  Plus,
  RefreshCw,
  Search,
  X,
  Image,
  FileText,
  Film,
  ChevronRight,
  Home,
  HardDrive,
  Loader2,
  Database,
  LogOut,
} from "lucide-react";

export default function S3Page() {
  const {
    buckets,
    objects,
    storageUsage,
    isLoading,
    currentBucket,
    fetchBuckets,
    fetchObjects,
    createBucket,
    uploadObject,
    deleteObject,
    renameObject,
    deleteBucket,
    fetchStorageUsage,
  } = useAwsStore();

  const [toast, setToast] = useState<{ message: string; type: ToastType } | null>(null);
  const [showCreateBucket, setShowCreateBucket] = useState(false);
  const [newBucketName, setNewBucketName] = useState("");
  const [currentPrefix, setCurrentPrefixState] = useState("");
  const [searchQuery, setSearchQuery] = useState("");
  const [selectedBucket, setSelectedBucket] = useState(currentBucket);
  const [uploading, setUploading] = useState(false);
  const [uploadProgress, setUploadProgress] = useState(0);
  const [dragOver, setDragOver] = useState(false);
  const [deleteConfirm, setDeleteConfirm] = useState<{ type: "bucket" | "object"; name: string } | null>(null);
  const [previewFile, setPreviewFile] = useState<{ name: string; url: string; type: string } | null>(null);
  const [renaming, setRenaming] = useState<{ name: string; newName: string } | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    fetchBuckets();
    fetchStorageUsage();
  }, [fetchBuckets, fetchStorageUsage]);

  useEffect(() => {
    if (selectedBucket) {
      fetchObjects(selectedBucket, currentPrefix);
    }
  }, [selectedBucket, currentPrefix, fetchObjects]);

  const showNotif = useCallback(
    (message: string, type: ToastType = "info") => {
      setToast({ message, type });
    },
    []
  );

  function formatBytes(bytes: number): string {
    if (bytes === 0) return "0 B";
    const k = 1024;
    const sizes = ["B", "KB", "MB", "GB", "TB"];
    const i = Math.floor(Math.log(bytes) / Math.log(k));
    return parseFloat((bytes / Math.pow(k, i)).toFixed(2)) + " " + sizes[i];
  }

  function formatDate(date: string): string {
    return new Date(date).toLocaleDateString("id-ID", {
      year: "numeric",
      month: "short",
      day: "numeric",
      hour: "2-digit",
      minute: "2-digit",
    });
  }

  function getFileIcon(name: string) {
    const ext = name.split(".").pop()?.toLowerCase();
    if (["jpg", "jpeg", "png", "gif", "webp", "svg"].includes(ext || "")) return <Image className="w-4 h-4 text-blue-500" />;
    if (["mp4", "webm", "avi", "mov"].includes(ext || "")) return <Film className="w-4 h-4 text-purple-500" />;
    if (["pdf", "doc", "docx", "txt", "json", "xml", "csv"].includes(ext || "")) return <FileText className="w-4 h-4 text-orange-500" />;
    return <File className="w-4 h-4 text-gray-400" />;
  }

  function getCurrentPath(): string[] {
    if (!currentPrefix) return [];
    return currentPrefix.split("/").filter(Boolean);
  }

  function navigateToFolder(prefix: string) {
    setCurrentPrefixState(prefix);
    sessionStorage.setItem("s3-prefix", prefix);
  }

  function navigateBreadcrumb(index: number) {
    const parts = getCurrentPath();
    const prefix = parts.slice(0, index + 1).join("/") + "/";
    navigateToFolder(prefix);
  }

  function goHome() {
    setCurrentPrefixState("");
    sessionStorage.setItem("s3-prefix", "");
  }

  async function handleCreateBucket() {
    if (!newBucketName.trim()) return;
    const result = await createBucket(newBucketName.trim());
    showNotif(
      result.success ? `Bucket ${newBucketName} berhasil dibuat` : result.message || "Gagal membuat bucket",
      result.success ? "success" : "error"
    );
    if (result.success) {
      setNewBucketName("");
      setShowCreateBucket(false);
      fetchStorageUsage();
    }
  }

  async function handleDeleteBucket() {
    if (!deleteConfirm || deleteConfirm.type !== "bucket") return;
    const result = await deleteBucket(deleteConfirm.name);
    showNotif(
      result.success ? "Bucket berhasil dihapus" : result.message || "Gagal menghapus bucket",
      result.success ? "success" : "error"
    );
    if (result.success) {
      if (selectedBucket === deleteConfirm.name) {
        setSelectedBucket("");
        setCurrentPrefixState("");
      }
      fetchStorageUsage();
    }
    setDeleteConfirm(null);
  }

  async function handleDeleteObject() {
    if (!deleteConfirm || deleteConfirm.type !== "object") return;
    const result = await deleteObject(selectedBucket, deleteConfirm.name);
    showNotif(
      result.success ? "Objek berhasil dihapus" : result.message || "Gagal menghapus objek",
      result.success ? "success" : "error"
    );
    setDeleteConfirm(null);
    if (result.success) fetchStorageUsage();
  }

  async function handleUpload(e: React.ChangeEvent<HTMLInputElement>) {
    const files = e.target.files;
    if (!files || !selectedBucket) return;
    setUploading(true);
    setUploadProgress(0);
    let uploaded = 0;
    for (let i = 0; i < files.length; i++) {
      const result = await uploadObject(selectedBucket, files[i], currentPrefix);
      if (!result.success) {
        showNotif(`Gagal mengunggah ${files[i].name}: ${result.message}`, "error");
      }
      uploaded++;
      setUploadProgress(Math.round((uploaded / files.length) * 100));
    }
    setUploading(false);
    setUploadProgress(0);
    if (uploaded > 0) {
      showNotif(`${uploaded} file berhasil diunggah`, "success");
      fetchStorageUsage();
    }
    if (fileInputRef.current) fileInputRef.current.value = "";
  }

  function handleDrop(e: React.DragEvent) {
    e.preventDefault();
    setDragOver(false);
    if (!selectedBucket) return;
    const files = e.dataTransfer.files;
    if (files.length === 0) return;
    setUploading(true);
    setUploadProgress(0);
    let uploaded = 0;
    Promise.all(
      Array.from(files).map(async (file) => {
        const result = await uploadObject(selectedBucket, file, currentPrefix);
        if (result.success) uploaded++;
        return result;
      })
    ).then(() => {
      setUploading(false);
      setUploadProgress(0);
      showNotif(`${uploaded} file berhasil diunggah`, "success");
      fetchStorageUsage();
    });
  }

  async function handleRename() {
    if (!renaming) return;
    const result = await renameObject(selectedBucket, renaming.name, renaming.newName);
    showNotif(
      result.success ? "Objek berhasil diganti nama" : result.message || "Gagal mengganti nama",
      result.success ? "success" : "error"
    );
    setRenaming(null);
  }

  async function fetchWithAuth(url: string): Promise<Response> {
    const token = getAuthToken();
    return fetch(url, {
      headers: token ? { Authorization: `Bearer ${token}` } : {},
    });
  }

  async function openPreview(obj: { name: string; isDirectory: boolean }) {
    if (obj.isDirectory) {
      navigateToFolder(obj.name);
      return;
    }
    const downloadUrl = `${process.env.NEXT_PUBLIC_API_URL || "http://localhost:3000"}/api/s3/${encodeURIComponent(selectedBucket)}/download/${encodeURIComponent(obj.name)}`;
    const ext = obj.name.split(".").pop()?.toLowerCase() || "";
    const imageExts = ["jpg", "jpeg", "png", "gif", "webp", "svg"];
    const videoExts = ["mp4", "webm", "avi", "mov"];
    const textExts = ["txt", "json", "xml", "csv", "md", "log", "yml", "yaml", "env"];

    try {
      if (textExts.includes(ext)) {
        const res = await fetchWithAuth(downloadUrl);
        const text = await res.text();
        setPreviewFile({ name: obj.name, url: text, type: "text" });
      } else {
        const res = await fetchWithAuth(downloadUrl);
        const blob = await res.blob();
        const blobUrl = URL.createObjectURL(blob);
        const type = imageExts.includes(ext) ? "image" : videoExts.includes(ext) ? "video" : ext === "pdf" ? "pdf" : "text";
        setPreviewFile({ name: obj.name, url: blobUrl, type: type as any });
      }
    } catch {
      showNotif("Gagal memuat pratinjau", "error");
    }
  }

  const filteredBuckets = buckets.filter((b) =>
    b.name.toLowerCase().includes(searchQuery.toLowerCase())
  );
  const filteredObjects = searchQuery
    ? objects.filter((o) => o.name.toLowerCase().includes(searchQuery.toLowerCase()))
    : objects;

  const usagePercent = storageUsage.total > 0
    ? Math.round((storageUsage.used / storageUsage.total) * 100)
    : 0;

  return (
    <div className="min-h-screen bg-gray-50">
      {toast && <Toast message={toast.message} type={toast.type} onClose={() => setToast(null)} />}

      <div className="flex h-screen">
        <aside className="w-72 bg-white border-r border-gray-200 flex flex-col">
          <div className="p-4 border-b border-gray-200">
            <div className="flex items-center justify-between mb-3">
              <div className="flex items-center gap-2">
                <Database className="w-5 h-5 text-aws-orange" />
                <h2 className="font-semibold text-gray-900">Amazon S3</h2>
              </div>
              <button
                onClick={() => { fetchBuckets(); fetchStorageUsage(); }}
                className="p-1.5 rounded-lg hover:bg-gray-100 text-gray-500"
              >
                <RefreshCw className="w-4 h-4" />
              </button>
            </div>
            <button
              onClick={() => setShowCreateBucket(true)}
              className="w-full flex items-center justify-center gap-2 px-4 py-2 bg-aws-orange text-white rounded-lg hover:bg-aws-orange/90 transition-colors text-sm font-medium"
            >
              <Plus className="w-4 h-4" />
              Buat Bucket
            </button>
          </div>

          <div className="p-3">
            <div className="relative">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-400" />
              <input
                type="text"
                placeholder="Cari bucket..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className="w-full pl-9 pr-3 py-2 text-sm border border-gray-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-aws-orange/20 focus:border-aws-orange"
              />
            </div>
          </div>

          <div className="flex-1 overflow-y-auto px-3 pb-3 space-y-0.5">
            {isLoading.buckets ? (
              <div className="flex items-center justify-center py-8">
                <Loader2 className="w-5 h-5 animate-spin text-gray-400" />
              </div>
            ) : filteredBuckets.length === 0 ? (
              <p className="text-center text-sm text-gray-400 py-8">
                {searchQuery ? "Bucket tidak ditemukan" : "Belum ada bucket"}
              </p>
            ) : (
              filteredBuckets.map((bucket) => {
                const displayName = bucket.name.replace(/^user-[^-]+-/, "");
                return (
                  <button
                    key={bucket.name}
                    onClick={() => { setSelectedBucket(bucket.name); setCurrentPrefixState(""); }}
                    className={cn(
                      "w-full flex items-center gap-3 px-3 py-2.5 rounded-lg text-sm transition-colors text-left",
                      selectedBucket === bucket.name
                        ? "bg-aws-orange/10 text-aws-orange font-medium"
                        : "text-gray-700 hover:bg-gray-100"
                    )}
                  >
                    <Folder className="w-4 h-4 flex-shrink-0" />
                    <span className="truncate flex-1">{displayName}</span>
                    <span className="text-xs text-gray-400">{bucket.objectCount}</span>
                  </button>
                );
              })
            )}
          </div>

          <div className="p-4 border-t border-gray-200">
            <div className="flex items-center justify-between text-xs text-gray-500 mb-2">
              <span>Penyimpanan</span>
              <span>{formatBytes(storageUsage.used)} / {formatBytes(storageUsage.total)}</span>
            </div>
            <div className="w-full h-2 bg-gray-200 rounded-full overflow-hidden">
              <div
                className={cn(
                  "h-full rounded-full transition-all duration-500",
                  usagePercent > 80 ? "bg-red-500" : usagePercent > 50 ? "bg-yellow-500" : "bg-aws-orange"
                )}
                style={{ width: `${Math.min(usagePercent, 100)}%` }}
              />
            </div>
            <p className="text-xs text-gray-400 mt-1">{usagePercent}% terpakai</p>
          </div>
        </aside>

        <main className="flex-1 flex flex-col overflow-hidden">
          {!selectedBucket ? (
            <div className="flex-1 flex items-center justify-center">
              <div className="text-center">
                <Database className="w-16 h-16 text-gray-300 mx-auto mb-4" />
                <h3 className="text-lg font-medium text-gray-700 mb-2">Pilih Bucket</h3>
                <p className="text-sm text-gray-400">Pilih bucket dari sidebar untuk melihat objek</p>
              </div>
            </div>
          ) : (
            <>
              <div className="px-6 py-4 border-b border-gray-200 bg-white">
                <div className="flex items-center justify-between mb-3">
                  <nav className="flex items-center gap-1 text-sm">
                    <button onClick={goHome} className="p-1 rounded hover:bg-gray-100 text-gray-500">
                      <Home className="w-4 h-4" />
                    </button>
                    <ChevronRight className="w-3 h-3 text-gray-400" />
                    <span className="font-medium text-gray-700">{selectedBucket.replace(/^user-[^-]+-/, "")}</span>
                    {getCurrentPath().map((part, idx) => (
                      <span key={idx} className="flex items-center gap-1">
                        <ChevronRight className="w-3 h-3 text-gray-400" />
                        <button
                          onClick={() => navigateBreadcrumb(idx)}
                          className="hover:text-aws-orange text-gray-600"
                        >
                          {part}
                        </button>
                      </span>
                    ))}
                  </nav>
                  <div className="flex items-center gap-2">
                    <button
                      onClick={() => fileInputRef.current?.click()}
                      disabled={uploading}
                      className="flex items-center gap-2 px-4 py-2 bg-aws-orange text-white rounded-lg hover:bg-aws-orange/90 transition-colors text-sm font-medium disabled:opacity-50"
                    >
                      {uploading ? (
                        <Loader2 className="w-4 h-4 animate-spin" />
                      ) : (
                        <Upload className="w-4 h-4" />
                      )}
                      Upload
                    </button>
                    <input
                      ref={fileInputRef}
                      type="file"
                      multiple
                      onChange={handleUpload}
                      className="hidden"
                    />
                    <button
                      onClick={() => { fetchObjects(selectedBucket, currentPrefix); fetchStorageUsage(); }}
                      className="p-2 rounded-lg hover:bg-gray-100 text-gray-500"
                    >
                      <RefreshCw className="w-4 h-4" />
                    </button>
                  </div>
                </div>

                {uploading && (
                  <div className="flex items-center gap-3">
                    <div className="flex-1 h-2 bg-gray-200 rounded-full overflow-hidden">
                      <div
                        className="h-full bg-aws-orange rounded-full transition-all duration-300"
                        style={{ width: `${uploadProgress}%` }}
                      />
                    </div>
                    <span className="text-xs text-gray-500">{uploadProgress}%</span>
                  </div>
                )}
              </div>

              <div
                className={cn(
                  "flex-1 overflow-y-auto transition-colors",
                  dragOver && "bg-aws-orange/5"
                )}
                onDragOver={(e) => { e.preventDefault(); setDragOver(true); }}
                onDragLeave={() => setDragOver(false)}
                onDrop={handleDrop}
              >
                {dragOver && (
                  <div className="flex items-center justify-center py-20 border-2 border-dashed border-aws-orange/30 m-4 rounded-xl bg-aws-orange/5">
                    <div className="text-center">
                      <Upload className="w-10 h-10 text-aws-orange mx-auto mb-2" />
                      <p className="text-aws-orange font-medium">Lepaskan file untuk mengunggah</p>
                    </div>
                  </div>
                )}

                {isLoading.objects ? (
                  <div className="flex items-center justify-center py-20">
                    <Loader2 className="w-8 h-8 animate-spin text-gray-400" />
                  </div>
                ) : filteredObjects.length === 0 ? (
                  <div className="flex items-center justify-center py-20">
                    <div className="text-center">
                      <Folder className="w-12 h-12 text-gray-300 mx-auto mb-3" />
                      <p className="text-gray-500 font-medium">Bucket kosong</p>
                      <p className="text-sm text-gray-400 mt-1">Upload file atau buat folder</p>
                    </div>
                  </div>
                ) : (
                  <table className="w-full">
                    <thead>
                      <tr className="border-b border-gray-200 text-left text-xs text-gray-500 uppercase">
                        <th className="px-6 py-3 font-medium">Nama</th>
                        <th className="px-6 py-3 font-medium w-32">Ukuran</th>
                        <th className="px-6 py-3 font-medium w-48">Terakhir Diubah</th>
                        <th className="px-6 py-3 font-medium w-32">Aksi</th>
                      </tr>
                    </thead>
                    <tbody>
                      {filteredObjects.map((obj) => (
                        <tr
                          key={obj.name}
                          className="border-b border-gray-100 hover:bg-gray-50 transition-colors"
                        >
                          <td className="px-6 py-3">
                            <button
                              onClick={() => openPreview(obj)}
                              className="flex items-center gap-3 text-sm group"
                            >
                              {obj.isDirectory ? (
                                <Folder className="w-4 h-4 text-yellow-500" />
                              ) : (
                                getFileIcon(obj.name)
                              )}
                              <span className="group-hover:text-aws-orange transition-colors truncate max-w-md">
                                {obj.name.split("/").pop()}
                              </span>
                            </button>
                          </td>
                          <td className="px-6 py-3 text-sm text-gray-500">
                            {obj.isDirectory ? "-" : formatBytes(obj.size)}
                          </td>
                          <td className="px-6 py-3 text-sm text-gray-500">
                            {formatDate(obj.lastModified)}
                          </td>
                          <td className="px-6 py-3">
                            <div className="flex items-center gap-1">
                              {!obj.isDirectory && (
                                <button
                                  onClick={() => {
                                    const dlUrl = `${process.env.NEXT_PUBLIC_API_URL || "http://localhost:3000"}/api/s3/${encodeURIComponent(selectedBucket)}/download/${encodeURIComponent(obj.name)}`;
                                    const token = getAuthToken();
                                    if (token) {
                                      fetch(dlUrl, { headers: { Authorization: `Bearer ${token}` } })
                                        .then(r => r.blob())
                                        .then(blob => { window.open(URL.createObjectURL(blob), "_blank"); })
                                        .catch(() => showNotif("Gagal mengunduh", "error"));
                                    }
                                  }}
                                  className="p-1.5 rounded hover:bg-blue-100 text-blue-600"
                                  title="Download"
                                >
                                  <Download className="w-3.5 h-3.5" />
                                </button>
                              )}
                              <button
                                onClick={() => setRenaming({ name: obj.name, newName: obj.name.split("/").pop() || "" })}
                                className="p-1.5 rounded hover:bg-green-100 text-green-600"
                                title="Ganti Nama"
                              >
                                <Edit3 className="w-3.5 h-3.5" />
                              </button>
                              <button
                                onClick={() => setDeleteConfirm({ type: "object", name: obj.name })}
                                className="p-1.5 rounded hover:bg-red-100 text-red-600"
                                title="Hapus"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            </div>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                )}
              </div>
            </>
          )}
        </main>
      </div>

      {showCreateBucket && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40">
          <div className="bg-white rounded-xl p-6 w-full max-w-md shadow-xl">
            <div className="flex items-center justify-between mb-4">
              <h3 className="text-lg font-semibold">Buat Bucket Baru</h3>
              <button onClick={() => setShowCreateBucket(false)} className="p-1 rounded hover:bg-gray-100">
                <X className="w-5 h-5" />
              </button>
            </div>
            <p className="text-sm text-gray-500 mb-4">
              Nama bucket hanya boleh mengandung huruf kecil, angka, titik, dan strip.
            </p>
            <input
              type="text"
              placeholder="nama-bucket-saya"
              value={newBucketName}
              onChange={(e) => setNewBucketName(e.target.value.toLowerCase().replace(/[^a-z0-9.-]/g, ""))}
              className="w-full px-4 py-2.5 border border-gray-200 rounded-lg mb-4 focus:outline-none focus:ring-2 focus:ring-aws-orange/20 focus:border-aws-orange"
              autoFocus
              onKeyDown={(e) => e.key === "Enter" && handleCreateBucket()}
            />
            <div className="flex justify-end gap-3">
              <button
                onClick={() => setShowCreateBucket(false)}
                className="px-4 py-2 text-sm border border-gray-200 rounded-lg hover:bg-gray-50"
              >
                Batal
              </button>
              <button
                onClick={handleCreateBucket}
                disabled={!newBucketName.trim()}
                className="px-4 py-2 text-sm bg-aws-orange text-white rounded-lg hover:bg-aws-orange/90 disabled:opacity-50"
              >
                Buat
              </button>
            </div>
          </div>
        </div>
      )}

      {deleteConfirm && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40">
          <div className="bg-white rounded-xl p-6 w-full max-w-md shadow-xl">
            <div className="flex items-center gap-3 mb-4">
              <div className="w-10 h-10 rounded-full bg-red-100 flex items-center justify-center">
                <Trash2 className="w-5 h-5 text-red-600" />
              </div>
              <div>
                <h3 className="text-lg font-semibold">Konfirmasi Hapus</h3>
                <p className="text-sm text-gray-500">
                  {deleteConfirm.type === "bucket"
                    ? `Bucket "${deleteConfirm.name.replace(/^user-[^-]+-/, "")}" akan dihapus permanen.`
                    : `Objek "${deleteConfirm.name.split("/").pop()}" akan dihapus permanen.`}
                </p>
              </div>
            </div>
            <div className="flex justify-end gap-3">
              <button
                onClick={() => setDeleteConfirm(null)}
                className="px-4 py-2 text-sm border border-gray-200 rounded-lg hover:bg-gray-50"
              >
                Batal
              </button>
              <button
                onClick={deleteConfirm.type === "bucket" ? handleDeleteBucket : handleDeleteObject}
                className="px-4 py-2 text-sm bg-red-600 text-white rounded-lg hover:bg-red-700"
              >
                Hapus
              </button>
            </div>
          </div>
        </div>
      )}

      {renaming && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40">
          <div className="bg-white rounded-xl p-6 w-full max-w-md shadow-xl">
            <h3 className="text-lg font-semibold mb-4">Ganti Nama Objek</h3>
            <input
              type="text"
              value={renaming.newName}
              onChange={(e) => setRenaming({ ...renaming, newName: e.target.value })}
              className="w-full px-4 py-2.5 border border-gray-200 rounded-lg mb-4 focus:outline-none focus:ring-2 focus:ring-aws-orange/20 focus:border-aws-orange"
              autoFocus
              onKeyDown={(e) => e.key === "Enter" && handleRename()}
            />
            <div className="flex justify-end gap-3">
              <button
                onClick={() => setRenaming(null)}
                className="px-4 py-2 text-sm border border-gray-200 rounded-lg hover:bg-gray-50"
              >
                Batal
              </button>
              <button
                onClick={handleRename}
                disabled={!renaming.newName.trim()}
                className="px-4 py-2 text-sm bg-aws-orange text-white rounded-lg hover:bg-aws-orange/90 disabled:opacity-50"
              >
                Simpan
              </button>
            </div>
          </div>
        </div>
      )}

      {previewFile && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60">
          <div className="bg-white rounded-xl w-full max-w-4xl max-h-[90vh] overflow-hidden shadow-xl">
            <div className="flex items-center justify-between px-6 py-4 border-b border-gray-200">
              <h3 className="font-semibold truncate">{previewFile.name}</h3>
              <button onClick={() => setPreviewFile(null)} className="p-1 rounded hover:bg-gray-100">
                <X className="w-5 h-5" />
              </button>
            </div>
            <div className="p-6 overflow-auto max-h-[70vh] flex items-center justify-center bg-gray-50">
              {previewFile.type === "image" && (
                <img src={previewFile.url} alt={previewFile.name} className="max-w-full max-h-[60vh] object-contain rounded-lg" />
              )}
              {previewFile.type === "video" && (
                <video controls className="max-w-full max-h-[60vh] rounded-lg">
                  <source src={previewFile.url} />
                </video>
              )}
              {previewFile.type === "pdf" && (
                <iframe src={previewFile.url} className="w-full h-[60vh] rounded-lg" />
              )}
              {previewFile.type === "text" && (
                <pre className="w-full text-sm bg-white p-4 rounded-lg border border-gray-200 overflow-auto max-h-[60vh] whitespace-pre-wrap font-mono">
                  {previewFile.url}
                </pre>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
