import { create } from "zustand";

const API_URL = process.env.NEXT_PUBLIC_API_URL || "http://localhost:3000";

export interface Ec2Instance {
  id: string;
  name: string;
  ami: string;
  instanceType: string;
  state: string;
  containerId: string | null;
  publicIp: string | null;
  privateIp: string | null;
  createdAt: string;
  securityGroups: string[];
}

export interface S3Bucket {
  name: string;
  created: string;
  size: number;
  objectCount: number;
}

export interface S3Object {
  name: string;
  size: number;
  lastModified: string;
  etag: string;
  isDirectory: boolean;
}

export interface StorageUsage {
  used: number;
  total: number;
}

interface AwsState {
  instances: Ec2Instance[];
  buckets: S3Bucket[];
  currentBucket: string;
  objects: S3Object[];
  storageUsage: StorageUsage;
  isLoading: {
    instances: boolean;
    buckets: boolean;
    objects: boolean;
  };

  fetchInstances: () => Promise<void>;
  fetchBuckets: () => Promise<void>;
  fetchObjects: (bucket: string, prefix?: string) => Promise<void>;
  launchInstance: (data: {
    name: string;
    ami: string;
    instanceType: string;
    securityGroupId?: string;
  }) => Promise<{ success: boolean; message?: string }>;
  createBucket: (name: string) => Promise<{ success: boolean; message?: string }>;
  uploadObject: (bucket: string, file: File, path?: string) => Promise<{ success: boolean; message?: string }>;
  deleteObject: (bucket: string, objectName: string) => Promise<{ success: boolean; message?: string }>;
  renameObject: (bucket: string, objectName: string, newName: string) => Promise<{ success: boolean; message?: string }>;
  updateInstanceStatus: (id: string, status: string) => void;
  deleteBucket: (name: string) => Promise<{ success: boolean; message?: string }>;
  fetchStorageUsage: () => Promise<void>;
}

function getToken(): string | null {
  try {
    const stored = localStorage.getItem("simaws-auth");
    if (stored) {
      const parsed = JSON.parse(stored);
      return parsed.state?.token || null;
    }
  } catch {
    return null;
  }
  return null;
}

async function apiFetch(path: string, options: RequestInit = {}): Promise<Response> {
  const token = getToken();
  const headers: Record<string, string> = {
    ...(options.headers as Record<string, string>),
  };
  if (token) {
    headers["Authorization"] = `Bearer ${token}`;
  }
  if (!(options.body instanceof FormData)) {
    headers["Content-Type"] = "application/json";
  }
  return fetch(`${API_URL}/api${path}`, {
    ...options,
    headers,
    credentials: "include",
  });
}

export const useAwsStore = create<AwsState>()((set, get) => ({
  instances: [],
  buckets: [],
  currentBucket: "",
  objects: [],
  storageUsage: { used: 0, total: 5 * 1024 * 1024 * 1024 },
  isLoading: { instances: false, buckets: false, objects: false },

  fetchInstances: async () => {
    set((s) => ({ isLoading: { ...s.isLoading, instances: true } }));
    try {
      const res = await apiFetch("/ec2");
      const json = await res.json();
      if (json.success) {
        set({ instances: json.data.instances });
      }
    } catch {
      console.error("Failed to fetch instances");
    } finally {
      set((s) => ({ isLoading: { ...s.isLoading, instances: false } }));
    }
  },

  fetchBuckets: async () => {
    set((s) => ({ isLoading: { ...s.isLoading, buckets: true } }));
    try {
      const res = await apiFetch("/s3");
      const json = await res.json();
      if (json.success) {
        set({ buckets: json.data.buckets });
      }
    } catch {
      console.error("Failed to fetch buckets");
    } finally {
      set((s) => ({ isLoading: { ...s.isLoading, buckets: false } }));
    }
  },

  fetchObjects: async (bucket: string, prefix: string = "") => {
    set((s) => ({ isLoading: { ...s.isLoading, objects: true }, currentBucket: bucket }));
    try {
      const params = new URLSearchParams({ prefix, recursive: "true" });
      const res = await apiFetch(`/s3/${encodeURIComponent(bucket)}/objects?${params}`);
      const json = await res.json();
      if (json.success) {
        set({ objects: json.data.objects });
      }
    } catch {
      console.error("Failed to fetch objects");
    } finally {
      set((s) => ({ isLoading: { ...s.isLoading, objects: false } }));
    }
  },

  launchInstance: async (data) => {
    try {
      const res = await apiFetch("/ec2", {
        method: "POST",
        body: JSON.stringify(data),
      });
      const json = await res.json();
      if (json.success) {
        await get().fetchInstances();
        return { success: true };
      }
      return { success: false, message: json.message };
    } catch {
      return { success: false, message: "Gagal meluncurkan instance" };
    }
  },

  createBucket: async (name) => {
    try {
      const res = await apiFetch("/s3", {
        method: "POST",
        body: JSON.stringify({ name }),
      });
      const json = await res.json();
      if (json.success) {
        await get().fetchBuckets();
        return { success: true };
      }
      return { success: false, message: json.message };
    } catch {
      return { success: false, message: "Gagal membuat bucket" };
    }
  },

  uploadObject: async (bucket, file, path) => {
    try {
      const formData = new FormData();
      formData.append("file", file);
      if (path) formData.append("path", path);
      const res = await apiFetch(`/s3/${encodeURIComponent(bucket)}/upload`, {
        method: "POST",
        body: formData,
      });
      const json = await res.json();
      if (json.success) {
        const { objects } = get();
        const currentPath = getCurrentPrefix();
        await get().fetchObjects(bucket, currentPath);
        return { success: true };
      }
      return { success: false, message: json.message };
    } catch {
      return { success: false, message: "Gagal mengunggah file" };
    }
  },

  deleteObject: async (bucket, objectName) => {
    try {
      const res = await apiFetch(
        `/s3/${encodeURIComponent(bucket)}/${encodeURIComponent(objectName)}`,
        { method: "DELETE" }
      );
      const json = await res.json();
      if (json.success) {
        const currentPath = getCurrentPrefix();
        await get().fetchObjects(bucket, currentPath);
        return { success: true };
      }
      return { success: false, message: json.message };
    } catch {
      return { success: false, message: "Gagal menghapus objek" };
    }
  },

  renameObject: async (bucket, objectName, newName) => {
    try {
      const res = await apiFetch(
        `/s3/${encodeURIComponent(bucket)}/rename/${encodeURIComponent(objectName)}`,
        {
          method: "PATCH",
          body: JSON.stringify({ newName }),
        }
      );
      const json = await res.json();
      if (json.success) {
        const currentPath = getCurrentPrefix();
        await get().fetchObjects(bucket, currentPath);
        return { success: true };
      }
      return { success: false, message: json.message };
    } catch {
      return { success: false, message: "Gagal mengganti nama objek" };
    }
  },

  updateInstanceStatus: (id, status) => {
    set((s) => ({
      instances: s.instances.map((inst) =>
        inst.id === id ? { ...inst, state: status } : inst
      ),
    }));
  },

  deleteBucket: async (name) => {
    try {
      const res = await apiFetch(`/s3/${encodeURIComponent(name)}`, {
        method: "DELETE",
      });
      const json = await res.json();
      if (json.success) {
        await get().fetchBuckets();
        return { success: true };
      }
      return { success: false, message: json.message };
    } catch {
      return { success: false, message: "Gagal menghapus bucket" };
    }
  },

  fetchStorageUsage: async () => {
    try {
      const res = await apiFetch("/s3/storage/usage");
      const json = await res.json();
      if (json.success) {
        set({ storageUsage: json.data.usage });
      }
    } catch {
      console.error("Failed to fetch storage usage");
    }
  },
}));

function getCurrentPrefix(): string {
  try {
    const stored = sessionStorage.getItem("s3-prefix");
    return stored || "";
  } catch {
    return "";
  }
}
