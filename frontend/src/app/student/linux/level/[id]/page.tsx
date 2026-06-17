"use client";

export const dynamic = "force-dynamic";

import { useEffect, useState, useCallback } from "react";
import { useParams, useRouter } from "next/navigation";
import dynamicImport from "next/dynamic";
import { useAuthStore } from "@/stores/authStore";
import { useTerminalStore } from "@/stores/terminalStore";
import { cn } from "@/lib/utils";

const XtermTerminal = dynamicImport(
  () => import("@/components/terminal/XtermTerminal").then((m) => m.XtermTerminal),
  { ssr: false }
);
import {
  ArrowLeft,
  CheckCircle2,
  Circle,
  Lightbulb,
  RotateCcw,
  Send,
  Timer,
  Loader2,
  AlertTriangle,
  ChevronRight,
  GraduationCap,
} from "lucide-react";

interface Assignment {
  id: string;
  title: string;
  description: string;
  type: "ESSAY" | "MULTIPLE_CHOICE" | "PRACTICE";
  points: number;
  timeLimit: number | null;
}

interface ModuleContent {
  id: string;
  title: string;
  description: string | null;
  content: string;
  level: number;
  isGuided: boolean;
  steps: string[];
  assignments: Assignment[];
}

const HINT_COST = [5, 10, 15];

export default function LevelPage() {
  const params = useParams();
  const router = useRouter();
  const levelId = params.id as string;
  const { user, token, isAuthenticated } = useAuthStore();
  const { activeSession, createSession, isLoading: sessionLoading } = useTerminalStore();

  const [module, setModule] = useState<ModuleContent | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [completedSteps, setCompletedSteps] = useState<Set<number>>(new Set());
  const [hintLevel, setHintLevel] = useState(0);
  const [timeLeft, setTimeLeft] = useState<number | null>(null);
  const [checking, setChecking] = useState(false);
  const [result, setResult] = useState<{ correct: boolean; message: string } | null>(null);
  const [showConfirmReset, setShowConfirmReset] = useState(false);
  const [resetting, setResetting] = useState(false);

  const isChallenge = module?.isGuided === false;

  useEffect(() => {
    if (!isAuthenticated || !token) {
      router.push("/login");
      return;
    }
  }, [isAuthenticated, token, router]);

  useEffect(() => {
    async function loadModule() {
      try {
        setLoading(true);
        const res = await fetch(
          `${process.env.NEXT_PUBLIC_API_URL || "http://localhost:3000"}/api/modules?level=${levelId}`,
          { headers: { Authorization: `Bearer ${token}` } }
        );
        const json = await res.json();
        if (!res.ok || !json.success) {
          throw new Error(json.message || "Gagal memuat modul");
        }

        const data = Array.isArray(json.data) ? json.data[0] : json.data;
        const mod = data;
        const lines = mod.content ? mod.content.split("\n") : [];
        const steps = lines.filter((l: string) => {
          const t = l.trim();
          return t.startsWith("-") || t.startsWith("*") || /^\d+[.)]/.test(t) || t.startsWith("## ");
        });

        setModule({
          ...mod,
          steps: steps.length > 0 ? steps : ["Ikuti petunjuk modul ini"],
          assignments: data.assignments || [],
          isGuided: mod.isGuided ?? true,
        });

        if (mod.timeLimit) {
          setTimeLeft(mod.timeLimit * 60);
        }
      } catch (err) {
        setError(err instanceof Error ? err.message : "Gagal memuat modul");
      } finally {
        setLoading(false);
      }
    }

    if (token) loadModule();
  }, [levelId, token]);

  useEffect(() => {
    if (timeLeft === null || timeLeft <= 0) return;
    const timer = setInterval(() => {
      setTimeLeft((prev) => {
        if (prev === null || prev <= 1) {
          clearInterval(timer);
          return 0;
        }
        return prev - 1;
      });
    }, 1000);
    return () => clearInterval(timer);
  }, [timeLeft]);

  const handleStartSession = useCallback(async () => {
    if (!token) return;
    try {
      await createSession(token);
    } catch {}
  }, [token, createSession]);

  const toggleStep = (index: number) => {
    setCompletedSteps((prev) => {
      const next = new Set(prev);
      if (next.has(index)) next.delete(index);
      else next.add(index);
      return next;
    });
  };

  const handleCheck = async () => {
    if (!token || !activeSession) return;
    setChecking(true);
    setResult(null);
    try {
      const res = await fetch(
        `${process.env.NEXT_PUBLIC_API_URL || "http://localhost:3000"}/api/grading/check`,
        {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            Authorization: `Bearer ${token}`,
          },
          body: JSON.stringify({ sessionId: activeSession.id, moduleId: levelId }),
        }
      );
      const json = await res.json();
      if (json.success) {
        setResult({ correct: json.data.correct, message: json.data.message });
      } else {
        setResult({ correct: false, message: "Gagal memeriksa jawaban" });
      }
    } catch {
      setResult({ correct: false, message: "Gagal terhubung ke server" });
    } finally {
      setChecking(false);
    }
  };

  const handleReset = async () => {
    if (!token || !activeSession) return;
    setResetting(true);
    try {
      await fetch(
        `${process.env.NEXT_PUBLIC_API_URL || "http://localhost:3000"}/api/linux/${activeSession.id}/reset`,
        {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            Authorization: `Bearer ${token}`,
          },
        }
      );
    } catch {}
    setResetting(false);
    setShowConfirmReset(false);
  };

  const formatTime = (seconds: number) => {
    const m = Math.floor(seconds / 60);
    const s = seconds % 60;
    return `${m.toString().padStart(2, "0")}:${s.toString().padStart(2, "0")}`;
  };

  if (!isAuthenticated || !token) return null;

  if (loading) {
    return (
      <div className="flex items-center justify-center min-h-screen bg-gray-950">
        <div className="text-center">
          <Loader2 className="w-8 h-8 animate-spin text-orange-500 mx-auto mb-4" />
          <p className="text-gray-400">Memuat modul...</p>
        </div>
      </div>
    );
  }

  if (error || !module) {
    return (
      <div className="flex items-center justify-center min-h-screen bg-gray-950">
        <div className="text-center max-w-md">
          <AlertTriangle className="w-12 h-12 text-red-400 mx-auto mb-4" />
          <h2 className="text-xl font-semibold text-white mb-2">Gagal Memuat Modul</h2>
          <p className="text-gray-400 mb-6">{error || "Modul tidak ditemukan"}</p>
          <button
            onClick={() => router.push("/student/linux")}
            className="inline-flex items-center gap-2 px-4 py-2 bg-orange-500 text-white rounded-lg hover:bg-orange-600"
          >
            <ArrowLeft className="w-4 h-4" />
            Kembali ke Hub
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-gray-950 flex flex-col">
      <header className="flex items-center justify-between px-4 py-3 bg-gray-900/80 border-b border-gray-800">
        <div className="flex items-center gap-3">
          <button
            onClick={() => router.push("/student/linux")}
            className="text-gray-400 hover:text-white transition-colors"
          >
            <ArrowLeft className="w-5 h-5" />
          </button>
          <div>
            <h1 className="text-sm font-semibold text-white">
              Level {module.level}: {module.title}
            </h1>
            <p className="text-xs text-gray-500">
              {isChallenge ? "Mode Tantangan" : "Mode Belajar"}
            </p>
          </div>
        </div>
        <div className="flex items-center gap-4">
          {timeLeft !== null && (
            <div className={cn("flex items-center gap-2 text-sm", timeLeft <= 60 ? "text-red-400" : "text-gray-400")}>
              <Timer className="w-4 h-4" />
              <span className="font-mono">{formatTime(timeLeft)}</span>
            </div>
          )}
          <div className="flex items-center gap-1 text-sm text-gray-400">
            <GraduationCap className="w-4 h-4" />
            <span>{module.assignments.length} Tugas</span>
          </div>
        </div>
      </header>

      <div className="flex-1 flex flex-col lg:flex-row">
        <div className="lg:w-[40%] overflow-y-auto border-r border-gray-800 bg-gray-900/30">
          <div className="p-6">
            {module.description && (
              <p className="text-sm text-gray-400 mb-6">{module.description}</p>
            )}

            <div className="prose prose-invert prose-sm max-w-none mb-6">
              {(module.content ?? "").split("\n").map((line, i) => {
                const isLi = line.trim().startsWith("-") || line.trim().startsWith("*");
                return (
                  <p key={i} className={cn("text-sm", isLi ? "text-gray-300" : "text-gray-400")}>
                    {line}
                  </p>
                );
              })}
            </div>

            {!isChallenge && module.steps.length > 0 && (
              <div className="mb-6">
                <h3 className="text-sm font-semibold text-white mb-3">Langkah-langkah</h3>
                <div className="space-y-2">
                  {module.steps.map((step, i) => (
                    <button
                      key={i}
                      onClick={() => toggleStep(i)}
                      className="flex items-start gap-3 w-full text-left p-2 rounded-lg hover:bg-gray-800/50 transition-colors"
                    >
                      {completedSteps.has(i) ? (
                        <CheckCircle2 className="w-5 h-5 text-green-500 mt-0.5 flex-shrink-0" />
                      ) : (
                        <Circle className="w-5 h-5 text-gray-600 mt-0.5 flex-shrink-0" />
                      )}
                      <span
                        className={cn(
                          "text-sm",
                          completedSteps.has(i) ? "text-gray-500 line-through" : "text-gray-300"
                        )}
                      >
                        {step.replace(/^[-*]\s*/, "")}
                      </span>
                    </button>
                  ))}
                </div>
                <div className="mt-4 flex items-center gap-2">
                  <div className="flex-1 h-1 bg-gray-800 rounded-full overflow-hidden">
                    <div
                      className="h-full bg-orange-500 rounded-full transition-all"
                      style={{ width: `${(completedSteps.size / module.steps.length) * 100}%` }}
                    />
                  </div>
                  <span className="text-xs text-gray-500">
                    {completedSteps.size}/{module.steps.length}
                  </span>
                </div>
              </div>
            )}

            {module.assignments.length > 0 && (
              <div className="mb-6">
                <h3 className="text-sm font-semibold text-white mb-3">Tugas</h3>
                <div className="space-y-2">
                  {module.assignments.map((assignment) => (
                    <div
                      key={assignment.id}
                      className="p-3 bg-gray-800/50 rounded-lg border border-gray-700/50"
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div>
                          <p className="text-sm text-white font-medium">{assignment.title}</p>
                          {assignment.description && (
                            <p className="text-xs text-gray-500 mt-1">{assignment.description}</p>
                          )}
                        </div>
                        <span className="text-xs text-orange-400 font-mono flex-shrink-0">
                          {assignment.points} pts
                        </span>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}

            <div className="flex flex-wrap gap-2">
              <button
                onClick={handleCheck}
                disabled={checking || !activeSession}
                className="flex items-center gap-2 px-4 py-2 bg-orange-500 hover:bg-orange-600 disabled:bg-gray-700 disabled:text-gray-500 text-white rounded-lg text-sm font-medium transition-colors"
              >
                {checking ? (
                  <Loader2 className="w-4 h-4 animate-spin" />
                ) : (
                  <Send className="w-4 h-4" />
                )}
                Periksa Jawaban
              </button>

              {hintLevel < 3 && (
                <button
                  onClick={() => setHintLevel((p) => Math.min(p + 1, 3))}
                  className="flex items-center gap-2 px-4 py-2 bg-purple-500/10 hover:bg-purple-500/20 text-purple-400 rounded-lg text-sm transition-colors"
                >
                  <Lightbulb className="w-4 h-4" />
                  Minta Hint ({HINT_COST[hintLevel]} pts)
                </button>
              )}

              <button
                onClick={() => setShowConfirmReset(true)}
                className="flex items-center gap-2 px-4 py-2 bg-gray-800 hover:bg-gray-700 text-gray-300 rounded-lg text-sm transition-colors"
              >
                <RotateCcw className="w-4 h-4" />
                Reset Terminal
              </button>

              {!activeSession && (
                <button
                  onClick={handleStartSession}
                  disabled={sessionLoading}
                  className="flex items-center gap-2 px-4 py-2 bg-green-600 hover:bg-green-700 text-white rounded-lg text-sm transition-colors"
                >
                  {sessionLoading ? (
                    <Loader2 className="w-4 h-4 animate-spin" />
                  ) : (
                    <ChevronRight className="w-4 h-4" />
                  )}
                  Mulai Sesi Terminal
                </button>
              )}
            </div>

            {result && (
              <div
                className={cn(
                  "mt-4 p-4 rounded-xl border",
                  result.correct
                    ? "bg-green-900/20 border-green-800/50"
                    : "bg-red-900/20 border-red-800/50"
                )}
              >
                <p className={cn("text-sm", result.correct ? "text-green-400" : "text-red-400")}>
                  {result.correct ? "✓ " : "✗ "}
                  {result.message}
                </p>
              </div>
            )}
          </div>
        </div>

        <div className="lg:w-[60%] flex flex-col">
          {!activeSession ? (
            <div className="flex-1 flex items-center justify-center bg-[#1a1b26]">
              <div className="text-center">
                <TerminalIcon />
                <p className="text-gray-500 text-sm mb-4">Mulai sesi terminal untuk mengerjakan tugas</p>
                <button
                  onClick={handleStartSession}
                  disabled={sessionLoading}
                  className="px-6 py-3 bg-orange-500 hover:bg-orange-600 disabled:bg-gray-700 text-white rounded-xl font-medium transition-colors"
                >
                  {sessionLoading ? "Menyiapkan..." : "Mulai Sesi Terminal"}
                </button>
              </div>
            </div>
          ) : (
            <div className="flex-1 p-2 bg-[#1a1b26]">
              <XtermTerminal sessionId={activeSession.id} token={token} />
            </div>
          )}
        </div>
      </div>

      {showConfirmReset && (
        <div className="fixed inset-0 bg-black/60 flex items-center justify-center z-50">
          <div className="bg-gray-900 rounded-xl border border-gray-800 p-6 max-w-sm mx-4">
            <h3 className="text-lg font-semibold text-white mb-2">Reset Terminal?</h3>
            <p className="text-sm text-gray-400 mb-6">
              Semua file di home directory akan dihapus (kecuali .bashrc dan .profile). Tugas yang sedang dikerjakan tidak akan hilang.
            </p>
            <div className="flex gap-3 justify-end">
              <button
                onClick={() => setShowConfirmReset(false)}
                className="px-4 py-2 bg-gray-800 hover:bg-gray-700 text-gray-300 rounded-lg text-sm transition-colors"
              >
                Batal
              </button>
              <button
                onClick={handleReset}
                disabled={resetting}
                className="px-4 py-2 bg-red-600 hover:bg-red-700 text-white rounded-lg text-sm transition-colors"
              >
                {resetting ? "Mereset..." : "Reset"}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

function TerminalIcon() {
  return (
    <svg className="w-16 h-16 text-gray-700 mx-auto mb-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M8 9l3 3-3 3m5 0h3M5 20h14a2 2 0 002-2V6a2 2 0 00-2-2H5a2 2 0 00-2 2v12a2 2 0 002 2z" />
    </svg>
  );
}
