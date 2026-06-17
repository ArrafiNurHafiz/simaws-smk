"use client";

export const dynamic = "force-dynamic";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import dynamicImport from "next/dynamic";
import { useAuthStore } from "@/stores/authStore";
import { useTerminalStore } from "@/stores/terminalStore";
import { Terminal, Loader2, ArrowLeft } from "lucide-react";

const XtermTerminal = dynamicImport(
  () => import("@/components/terminal/XtermTerminal").then((m) => m.XtermTerminal),
  { ssr: false }
);

export default function TerminalPage() {
  const router = useRouter();
  const { user, token, isAuthenticated } = useAuthStore();
  const { activeSession, createSession, isLoading, error } = useTerminalStore();
  const [initializing, setInitializing] = useState(false);

  useEffect(() => {
    if (!isAuthenticated || !token) {
      router.push("/login");
      return;
    }
  }, [isAuthenticated, token, router]);

  useEffect(() => {
    if (token && !activeSession && !initializing) {
      setInitializing(true);
      createSession(token)
        .catch(() => {
          router.push("/student/linux");
        })
        .finally(() => setInitializing(false));
    }
  }, [token, activeSession, initializing, createSession, router]);

  if (!isAuthenticated || !token) return null;

  if (isLoading || initializing) {
    return (
      <div className="flex items-center justify-center h-screen bg-[#1a1b26]">
        <div className="text-center">
          <Loader2 className="w-8 h-8 animate-spin text-orange-500 mx-auto mb-4" />
          <p className="text-gray-400">Menyiapkan terminal...</p>
        </div>
      </div>
    );
  }

  if (error) {
    return (
      <div className="flex items-center justify-center h-screen bg-[#1a1b26]">
        <div className="text-center max-w-md">
          <Terminal className="w-12 h-12 text-red-400 mx-auto mb-4" />
          <h2 className="text-xl font-semibold text-white mb-2">Gagal Memulai Sesi</h2>
          <p className="text-gray-400 mb-6">{error}</p>
          <button
            onClick={() => router.push("/student/linux")}
            className="inline-flex items-center gap-2 px-4 py-2 bg-orange-500 text-white rounded-lg hover:bg-orange-600 transition-colors"
          >
            <ArrowLeft className="w-4 h-4" />
            Kembali
          </button>
        </div>
      </div>
    );
  }

  if (!activeSession) return null;

  return (
    <div className="h-screen flex flex-col bg-[#1a1b26]">
      <div className="flex items-center justify-between px-4 py-2 bg-[#16161e] border-b border-white/5">
        <button
          onClick={() => router.push("/student/linux")}
          className="flex items-center gap-2 text-gray-400 hover:text-white transition-colors"
        >
          <ArrowLeft className="w-4 h-4" />
          <span className="text-sm">Keluar</span>
        </button>
        <div className="flex items-center gap-2">
          <div className="w-2 h-2 rounded-full bg-green-500" />
          <span className="text-sm text-gray-400">Terminal Aktif</span>
        </div>
      </div>
      <div className="flex-1 p-2">
        <XtermTerminal sessionId={activeSession.id} token={token} />
      </div>
    </div>
  );
}
