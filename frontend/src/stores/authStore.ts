import { create } from "zustand";
import { persist, createJSONStorage } from "zustand/middleware";

export interface User {
  id: string;
  name: string;
  email: string;
  role: "SUPERADMIN" | "GURU" | "SISWA";
  avatar: string | null;
  createdAt?: string;
}

interface AuthState {
  user: User | null;
  token: string | null;
  isAuthenticated: boolean;
  isLoading: boolean;
  setAuth: (user: User, token: string) => void;
  setLoading: (loading: boolean) => void;
  logout: () => void;
}

const API_URL = process.env.NEXT_PUBLIC_API_URL || "http://localhost:3000";

async function fetchWithAuth(url: string, token: string | null): Promise<Response> {
  const headers: Record<string, string> = {
    "Content-Type": "application/json",
  };
  if (token) {
    headers["Authorization"] = `Bearer ${token}`;
  }
  return fetch(url, { headers, credentials: "include" });
}

export const useAuthStore = create<AuthState>()(
  persist(
    (set, get) => ({
      user: null,
      token: null,
      isAuthenticated: false,
      isLoading: false,

      setAuth: (user: User, token: string) => {
        set({ user, token, isAuthenticated: true, isLoading: false });
      },

      setLoading: (loading: boolean) => {
        set({ isLoading: loading });
      },

      logout: () => {
        const { token } = get();
        if (token) {
          fetchWithAuth(`${API_URL}/api/auth/logout`, token).catch(() => {});
        }
        set({ user: null, token: null, isAuthenticated: false, isLoading: false });
      },
    }),
    {
      name: "simaws-auth",
      storage: createJSONStorage(() => {
        if (typeof window !== "undefined") return localStorage;
        return { getItem: () => null, setItem: () => {}, removeItem: () => {} };
      }),
      partialize: (state) => ({
        user: state.user,
        token: state.token,
        isAuthenticated: state.isAuthenticated,
      }),
    }
  )
);

export async function loginUser(email: string, password: string): Promise<{ success: boolean; message?: string }> {
  try {
    const res = await fetch(`${API_URL}/api/auth/login`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      credentials: "include",
      body: JSON.stringify({ email, password }),
    });

    const json = await res.json();
    if (!res.ok || !json.success) {
      return { success: false, message: json.message || "Login gagal" };
    }

    useAuthStore.getState().setAuth(json.data.user, json.data.accessToken);
    return { success: true };
  } catch {
    return { success: false, message: "Terjadi kesalahan jaringan" };
  }
}

export async function registerUser(data: {
  name: string;
  email: string;
  password: string;
  confirmPassword: string;
  role?: string;
}): Promise<{ success: boolean; message?: string; errors?: Record<string, string[]> }> {
  try {
    const res = await fetch(`${API_URL}/api/auth/register`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      credentials: "include",
      body: JSON.stringify(data),
    });

    const json = await res.json();
    if (!res.ok || !json.success) {
      return {
        success: false,
        message: json.message || "Registrasi gagal",
        errors: json.errors,
      };
    }

    useAuthStore.getState().setAuth(json.data.user, json.data.accessToken);
    return { success: true };
  } catch {
    return { success: false, message: "Terjadi kesalahan jaringan" };
  }
}
