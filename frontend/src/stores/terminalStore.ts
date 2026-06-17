import { create } from "zustand";

export interface LinuxSession {
  id: string;
  containerId: string | null;
  userId: string;
  status: "ACTIVE" | "EXPIRED" | "TERMINATED";
  containerStatus: string | null;
  startedAt: string;
  endedAt: string | null;
}

interface TerminalState {
  activeSession: LinuxSession | null;
  sessions: LinuxSession[];
  isLoading: boolean;
  error: string | null;
  createSession: (token: string) => Promise<LinuxSession>;
  fetchSessions: (token: string) => Promise<void>;
  stopSession: (id: string, token: string) => Promise<void>;
  setActiveSession: (session: LinuxSession | null) => void;
}

const API_URL = process.env.NEXT_PUBLIC_API_URL || "http://localhost:3000";

async function authFetch(url: string, token: string, options?: RequestInit): Promise<Response> {
  return fetch(url, {
    ...options,
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${token}`,
      ...options?.headers,
    },
  });
}

export const useTerminalStore = create<TerminalState>()((set, get) => ({
  activeSession: null,
  sessions: [],
  isLoading: false,
  error: null,

  createSession: async (token: string) => {
    set({ isLoading: true, error: null });
    try {
      const res = await authFetch(`${API_URL}/api/linux`, token, {
        method: "POST",
      });
      const json = await res.json();
      if (!res.ok || !json.success) {
        throw new Error(json.message || "Gagal membuat sesi");
      }
      const session = json.data.session;
      set((state) => ({
        activeSession: session,
        sessions: [session, ...state.sessions],
        isLoading: false,
      }));
      return session;
    } catch (err) {
      const msg = err instanceof Error ? err.message : "Gagal membuat sesi";
      set({ isLoading: false, error: msg });
      throw err;
    }
  },

  fetchSessions: async (token: string) => {
    set({ isLoading: true, error: null });
    try {
      const res = await authFetch(`${API_URL}/api/linux`, token);
      const json = await res.json();
      if (!res.ok || !json.success) {
        throw new Error(json.message || "Gagal memuat sesi");
      }
      set({ sessions: json.data.sessions, isLoading: false });
    } catch (err) {
      const msg = err instanceof Error ? err.message : "Gagal memuat sesi";
      set({ isLoading: false, error: msg });
    }
  },

  stopSession: async (id: string, token: string) => {
    set({ isLoading: true, error: null });
    try {
      const res = await authFetch(`${API_URL}/api/linux/${id}`, token, {
        method: "DELETE",
      });
      const json = await res.json();
      if (!res.ok || !json.success) {
        throw new Error(json.message || "Gagal mengakhiri sesi");
      }
      set((state) => ({
        sessions: state.sessions.map((s) => (s.id === id ? json.data.session : s)),
        activeSession: state.activeSession?.id === id ? null : state.activeSession,
        isLoading: false,
      }));
    } catch (err) {
      const msg = err instanceof Error ? err.message : "Gagal mengakhiri sesi";
      set({ isLoading: false, error: msg });
    }
  },

  setActiveSession: (session: LinuxSession | null) => {
    set({ activeSession: session });
  },
}));
