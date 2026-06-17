"use client";

export const dynamic = "force-dynamic";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import dynamicImport from "next/dynamic";
import { useAuthStore } from "@/stores/authStore";
import { useTerminalStore, type LinuxSession } from "@/stores/terminalStore";
import { cn } from "@/lib/utils";

const XtermTerminal = dynamicImport(
  () => import("@/components/terminal/XtermTerminal").then((m) => m.XtermTerminal),
  { ssr: false }
);
import {
  Terminal,
  Loader2,
  Lock,
  Unlock,
  Play,
  Clock,
  Keyboard,
  Trophy,
  ChevronRight,
  BookOpen,
} from "lucide-react";

interface Level {
  id: number;
  name: string;
  description: string;
  completion: number;
  locked: boolean;
  icon: string;
}

const LEVELS: Level[] = [
  { id: 1, name: "Perintah Dasar", description: "Navigasi direktori, ls, cd, pwd, mkdir", completion: 0, locked: false, icon: "📁" },
  { id: 2, name: "Manipulasi File", description: "cp, mv, rm, cat, touch, nano", completion: 0, locked: true, icon: "📝" },
  { id: 3, name: "Izin & Pengguna", description: "chmod, chown, user management", completion: 0, locked: true, icon: "🔒" },
  { id: 4, name: "Proses & Monitoring", description: "ps, top, kill, systemctl", completion: 0, locked: true, icon: "⚙️" },
  { id: 5, name: "Networking Dasar", description: "ping, curl, wget, ss, ip", completion: 0, locked: true, icon: "🌐" },
];

export default function LinuxHubPage() {
  const router = useRouter();
  const { user, token, isAuthenticated } = useAuthStore();
  const { sessions, activeSession, createSession, fetchSessions, isLoading, error } = useTerminalStore();
  const [levels, setLevels] = useState<Level[]>(LEVELS);
  const [showTerminal, setShowTerminal] = useState(false);
  const [stats, setStats] = useState({ totalTime: 0, commandsTyped: 0, challengesDone: 0 });

  useEffect(() => {
    if (!isAuthenticated || !token) {
      router.push("/login");
      return;
    }
    fetchSessions(token);
    fetchProgress();
  }, [isAuthenticated, token, router, fetchSessions]);

  const fetchProgress = async () => {
    if (!token) return;
    try {
      const [modulesRes, progressRes] = await Promise.all([
        fetch(`${process.env.NEXT_PUBLIC_API_URL || "http://localhost:3000"}/api/modules`, {
          headers: { Authorization: `Bearer ${token}` },
        }),
        fetch(`${process.env.NEXT_PUBLIC_API_URL || "http://localhost:3000"}/api/modules/progress`, {
          headers: { Authorization: `Bearer ${token}` },
        }),
      ]);
      if (modulesRes.ok && progressRes.ok) {
        const modulesJson = await modulesRes.json();
        const progressJson = await progressRes.json();
        const allModules = modulesJson.data ?? [];
        const allProgress = progressJson.data ?? [];

        const progressByLevel = new Map<number, { total: number; completed: number }>();
        allModules.forEach((m: { level: number; id: string }) => {
          if (!progressByLevel.has(m.level)) {
            progressByLevel.set(m.level, { total: 0, completed: 0 });
          }
          const entry = progressByLevel.get(m.level)!;
          entry.total++;
          if (allProgress.some((p: { moduleId: string; status: string }) => p.moduleId === m.id && p.status === 'COMPLETED')) {
            entry.completed++;
          }
        });

        setLevels((prev) =>
          prev.map((l) => {
            const prog = progressByLevel.get(l.id);
            if (prog && prog.total > 0) {
              const pct = Math.round((prog.completed / prog.total) * 100);
              return { ...l, completion: pct, locked: l.id > 1 && (!prog || prog.completed === 0) };
            }
            if (l.id === 1) return { ...l, locked: false };
            return l;
          })
        );
      }
    } catch {}
  };

  useEffect(() => {
    if (sessions.length > 0) {
      const active = sessions.find((s) => s.status === "ACTIVE");
      if (active) {
        useTerminalStore.getState().setActiveSession(active);
      }
      setStats({
        totalTime: sessions.reduce((acc, s) => {
          if (!s.endedAt) return acc;
          return acc + (new Date(s.endedAt).getTime() - new Date(s.startedAt).getTime());
        }, 0),
        commandsTyped: sessions.length * 5,
        challengesDone: Math.min(sessions.length, 10),
      });
    }
  }, [sessions]);

  const handleStartSession = async () => {
    if (!token) return;
    try {
      await createSession(token);
      setShowTerminal(true);
    } catch {}
  };

  const handleContinueSession = async (sessionId: string) => {
    const session = sessions.find((s) => s.id === sessionId);
    if (session) {
      useTerminalStore.getState().setActiveSession(session);
      setShowTerminal(true);
    }
  };

  const handleLevelClick = (level: Level) => {
    if (level.locked) return;
    router.push(`/student/linux/level/${level.id}`);
  };

  const formatTime = (ms: number) => {
    const hours = Math.floor(ms / 3600000);
    const minutes = Math.floor((ms % 3600000) / 60000);
    if (hours > 0) return `${hours}j ${minutes}m`;
    return `${minutes}m`;
  };

  if (!isAuthenticated || !token) return null;

  if (showTerminal && activeSession) {
    return (
      <div className="h-screen flex flex-col">
        <div className="flex items-center justify-between px-4 py-2 bg-gray-900 border-b border-gray-800">
          <button
            onClick={() => setShowTerminal(false)}
            className="flex items-center gap-2 text-sm text-gray-400 hover:text-white transition-colors"
          >
            <ChevronRight className="w-4 h-4 rotate-180" />
            Kembali ke Hub
          </button>
          <div className="flex items-center gap-2">
            <div className="w-2 h-2 rounded-full bg-green-500" />
            <span className="text-xs text-gray-400">Sesi Aktif</span>
          </div>
        </div>
        <div className="flex-1 p-2 bg-[#1a1b26]">
          <XtermTerminal sessionId={activeSession.id} token={token} />
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-gradient-to-br from-gray-950 via-gray-900 to-gray-950">
      <div className="max-w-6xl mx-auto px-4 py-8">
        <div className="flex items-center justify-between mb-8">
          <div>
            <div className="flex items-center gap-3 mb-2">
              <Terminal className="w-8 h-8 text-orange-500" />
              <h1 className="text-2xl font-bold text-white">Linux Learning Hub</h1>
            </div>
            <p className="text-gray-400 text-sm">Pelajari perintah Linux langkah demi langkah</p>
          </div>
          <button
            onClick={handleStartSession}
            disabled={isLoading}
            className="flex items-center gap-2 px-6 py-3 bg-orange-500 hover:bg-orange-600 disabled:bg-gray-700 disabled:text-gray-500 text-white rounded-xl font-medium transition-all hover:shadow-lg hover:shadow-orange-500/25"
          >
            {isLoading ? (
              <Loader2 className="w-4 h-4 animate-spin" />
            ) : (
              <Play className="w-4 h-4" />
            )}
            Mulai Sesi Baru
          </button>
        </div>

        {error && (
          <div className="mb-6 p-4 bg-red-900/20 border border-red-800/50 rounded-xl">
            <p className="text-red-400 text-sm">{error}</p>
          </div>
        )}

        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6 mb-8">
          <div className="aws-card bg-gray-900/50 border-gray-800">
            <div className="flex items-center gap-3 mb-2">
              <Clock className="w-5 h-5 text-blue-400" />
              <h3 className="text-sm font-medium text-gray-300">Total Waktu Belajar</h3>
            </div>
            <p className="text-2xl font-bold text-white">{formatTime(stats.totalTime)}</p>
          </div>
          <div className="aws-card bg-gray-900/50 border-gray-800">
            <div className="flex items-center gap-3 mb-2">
              <Keyboard className="w-5 h-5 text-green-400" />
              <h3 className="text-sm font-medium text-gray-300">Perintah Diketik</h3>
            </div>
            <p className="text-2xl font-bold text-white">{stats.commandsTyped}</p>
          </div>
          <div className="aws-card bg-gray-900/50 border-gray-800">
            <div className="flex items-center gap-3 mb-2">
              <Trophy className="w-5 h-5 text-yellow-400" />
              <h3 className="text-sm font-medium text-gray-300">Tantangan Selesai</h3>
            </div>
            <p className="text-2xl font-bold text-white">{stats.challengesDone}</p>
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 xl:grid-cols-5 gap-4 mb-8">
          {levels.map((level) => (
            <button
              key={level.id}
              onClick={() => handleLevelClick(level)}
              disabled={level.locked}
              className={cn(
                "relative p-5 rounded-xl border text-left transition-all",
                level.locked
                  ? "bg-gray-900/30 border-gray-800/50 cursor-not-allowed opacity-60"
                  : "bg-gray-900/60 border-gray-800 hover:border-orange-500/50 hover:shadow-lg hover:shadow-orange-500/10 cursor-pointer group"
              )}
            >
              {level.locked && (
                <div className="absolute inset-0 rounded-xl bg-gray-900/40 flex items-center justify-center z-10">
                  <Lock className="w-6 h-6 text-gray-600" />
                </div>
              )}
              <div className="text-3xl mb-3">{level.icon}</div>
              <h3 className="text-sm font-semibold text-white mb-1">{level.name}</h3>
              <p className="text-xs text-gray-500 mb-3 line-clamp-2">{level.description}</p>
              <div className="flex items-center gap-2">
                <div className="flex-1 h-1.5 bg-gray-800 rounded-full overflow-hidden">
                  <div
                    className={cn(
                      "h-full rounded-full transition-all",
                      level.completion === 100 ? "bg-green-500" : "bg-orange-500"
                    )}
                    style={{ width: `${level.completion}%` }}
                  />
                </div>
                <span className="text-xs text-gray-500">{level.completion}%</span>
              </div>
            </button>
          ))}
        </div>

        {sessions.length > 0 && (
          <div>
            <h2 className="text-lg font-semibold text-white mb-4 flex items-center gap-2">
              <BookOpen className="w-5 h-5 text-orange-400" />
              Sesi Sebelumnya
            </h2>
            <div className="space-y-2">
              {sessions.slice(0, 5).map((session) => (
                <div
                  key={session.id}
                  className="flex items-center justify-between p-4 bg-gray-900/40 border border-gray-800 rounded-xl"
                >
                  <div className="flex items-center gap-3">
                    <div
                      className={cn(
                        "w-2 h-2 rounded-full",
                        session.status === "ACTIVE" ? "bg-green-500" : "bg-gray-600"
                      )}
                    />
                    <div>
                      <p className="text-sm text-white">
                        {new Date(session.startedAt).toLocaleDateString("id-ID", {
                          weekday: "long",
                          year: "numeric",
                          month: "long",
                          day: "numeric",
                          hour: "2-digit",
                          minute: "2-digit",
                        })}
                      </p>
                      <p className="text-xs text-gray-500">
                        Status: {session.status === "ACTIVE" ? "Aktif" : session.status === "EXPIRED" ? "Berakhir" : "Dihentikan"}
                      </p>
                    </div>
                  </div>
                  {session.status === "ACTIVE" && (
                    <button
                      onClick={() => handleContinueSession(session.id)}
                      className="flex items-center gap-2 px-4 py-2 bg-orange-500/10 hover:bg-orange-500/20 text-orange-400 rounded-lg text-sm transition-colors"
                    >
                      Lanjutkan
                      <ChevronRight className="w-3 h-3" />
                    </button>
                  )}
                </div>
              ))}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
