import { type ClassValue, clsx } from "clsx";
import { twMerge } from "tailwind-merge";

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

export const API_URL = process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:3000";

export function extractArray<T>(json: any, key: string): T[] {
  if (!json) return [];
  const raw = json.data ?? json[key];
  if (Array.isArray(raw)) return raw as T[];
  if (raw?.[key] && Array.isArray(raw[key])) return raw[key] as T[];
  return [];
}

export function getAuthToken(): string | null {
  if (typeof window === "undefined") return null;
  try {
    const stored = localStorage.getItem("simaws-auth");
    if (!stored) return null;
    const parsed = JSON.parse(stored);
    return parsed?.state?.token ?? null;
  } catch {
    return null;
  }
}
