"use client";

import { useEffect, useState, useCallback } from "react";
import { useRouter } from "next/navigation";
import { useAuthStore } from "@/stores/authStore";
import { Toast, showToast, type ToastType } from "@/components/shared/Toast";
import { cn } from "@/lib/utils";
import {
  User,
  Mail,
  Calendar,
  Edit3,
  Save,
  X,
  Star,
  Award,
  BookOpen,
  Target,
  Clock,
  Keyboard,
  Trophy,
  CheckCircle,
  Loader2,
  Download,
  FileText,
  ChevronRight,
  AlertCircle,
} from "lucide-react";

const API_URL = process.env.NEXT_PUBLIC_API_URL || "http://localhost:3000";

interface Badge {
  code: string;
  name: string;
  icon: string;
  desc: string;
  category: string;
  earned?: string;
  progress?: string;
}

const BADGES: Badge[] = [
  { code: "cloud-beginner", name: "Cloud Beginner", icon: "☁️", desc: "Login pertama kali", category: "AWS" },
  { code: "bucket-master", name: "Bucket Master", icon: "🪣", desc: "Buat 10 S3 bucket", category: "AWS" },
  { code: "instance-hero", name: "Instance Hero", icon: "💻", desc: "Jalankan 5 EC2 instance", category: "AWS" },
  { code: "iam-expert", name: "IAM Expert", icon: "🔐", desc: "Buat 5 policy IAM", category: "AWS" },
  { code: "lambda-wizard", name: "Lambda Wizard", icon: "⚡", desc: "Deploy 5 Lambda function", category: "AWS" },
  { code: "architect", name: "Architect", icon: "🏗️", desc: "Gunakan 5 service berbeda", category: "AWS" },
  { code: "linux-newbie", name: "Linux Newbie", icon: "🐧", desc: "Selesaikan modul 1.1", category: "Linux" },
  { code: "file-master", name: "File Master", icon: "📁", desc: "Selesaikan Level 1 penuh", category: "Linux" },
  { code: "permission-guru", name: "Permission Guru", icon: "🔒", desc: "Jawab benar 10 soal permission", category: "Linux" },
  { code: "script-wizard", name: "Script Wizard", icon: "📜", desc: "Buat dan jalankan 5 bash script", category: "Linux" },
  { code: "speed-runner", name: "Speed Runner", icon: "⚡", desc: "Selesaikan challenge < 2 menit", category: "Linux" },
  { code: "no-hint-hero", name: "No Hint Hero", icon: "🎯", desc: "10 soal berturut tanpa hint", category: "Linux" },
  { code: "persistent", name: "Persistent", icon: "🔄", desc: "Coba ulang soal > 5 kali", category: "Linux" },
];

interface ProfileStats {
  totalPoints: number;
  assignmentsCompleted: number;
  assignmentsTotal: number;
  modulesCompleted: number;
  modulesTotal: number;
  challengesNoHint: number;
  totalLearningHours: number;
  commandsTyped: number;
}

interface UserBadge extends Badge {
  earned?: string;
  progress?: string;
}

export default function StudentProfilePage() {
  const router = useRouter();
  const { user, token, isAuthenticated } = useAuthStore();
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [toast, setToast] = useState<{ message: string; type: ToastType } | null>(null);
  const [editing, setEditing] = useState(false);
  const [editName, setEditName] = useState("");
  const [savingName, setSavingName] = useState(false);
  const [profileStats, setProfileStats] = useState<ProfileStats>({
    totalPoints: 0,
    assignmentsCompleted: 0,
    assignmentsTotal: 0,
    modulesCompleted: 0,
    modulesTotal: 0,
    challengesNoHint: 0,
    totalLearningHours: 0,
    commandsTyped: 0,
  });
  const [userBadges, setUserBadges] = useState<UserBadge[]>(BADGES.map((b) => ({ ...b })));
  const [certificates, setCertificates] = useState<{ level: string; completed: boolean }[]>([]);

  useEffect(() => {
    if (!isAuthenticated || !token) {
      router.push("/login");
      return;
    }
    fetchProfile();
  }, [isAuthenticated, token, router]);

  const fetchProfile = useCallback(async () => {
    if (!token) return;
    setLoading(true);
    setError(null);
    try {
      const res = await fetch(`${API_URL}/api/student/profile`, {
        headers: { Authorization: `Bearer ${token}` },
      });
      if (res.ok) {
        const json = await res.json();
        const d = json.data || json;
        if (d.stats) setProfileStats(d.stats);
        if (d.badges) {
          const merged = BADGES.map((badge) => {
            const earned = d.badges.find((b: UserBadge) => b.code === badge.code);
            return earned ? { ...badge, earned: earned.earned, progress: earned.progress } : badge;
          });
          setUserBadges(merged);
        }
        if (d.certificates) setCertificates(d.certificates);
      }
    } catch (e) {
      setError("Gagal memuat data profil");
    } finally {
      setLoading(false);
    }
  }, [token]);

  const handleSaveName = async () => {
    if (!token || !editName.trim()) return;
    setSavingName(true);
    try {
      const res = await fetch(`${API_URL}/api/student/profile`, {
        method: "PATCH",
        headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
        body: JSON.stringify({ name: editName.trim() }),
      });
      if (res.ok) {
        useAuthStore.getState().setAuth({ ...user!, name: editName.trim() }, token);
        setEditing(false);
        showToast(setToast, "Nama berhasil diperbarui", "success");
      } else {
        showToast(setToast, "Gagal memperbarui nama", "error");
      }
    } catch {
      showToast(setToast, "Terjadi kesalahan jaringan", "error");
    } finally {
      setSavingName(false);
    }
  };

  const handleDownloadCertificate = () => {
    showToast(setToast, "Sertifikat akan tersedia setelah menyelesaikan semua modul di level tersebut", "info");
  };

  if (!isAuthenticated || !token) return null;

  if (loading) {
    return (
      <div className="max-w-5xl mx-auto space-y-6 animate-pulse">
        <div className="h-48 bg-gray-200 rounded-2xl" />
        <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
          {[1, 2, 3, 4].map((i) => <div key={i} className="h-24 bg-gray-200 rounded-xl" />)}
        </div>
        <div className="h-64 bg-gray-200 rounded-2xl" />
      </div>
    );
  }

  if (error) {
    return (
      <div className="flex flex-col items-center justify-center min-h-[60vh] gap-4">
        <AlertCircle className="w-12 h-12 text-red-400" />
        <p className="text-gray-600">{error}</p>
        <button onClick={fetchProfile} className="px-6 py-3 bg-aws-orange text-white rounded-xl font-medium hover:bg-aws-orange/90 transition-colors">
          Coba Lagi
        </button>
      </div>
    );
  }

  const currentBadges = userBadges.filter((b) => b.earned);
  const lockedBadges = userBadges.filter((b) => !b.earned);

  return (
    <div className="max-w-5xl mx-auto space-y-8">
      {toast && <Toast message={toast.message} type={toast.type} onClose={() => setToast(null)} />}

      <div className="bg-white rounded-2xl border border-gray-200 p-6 md:p-8">
        <div className="flex items-start gap-6">
          <div className="w-20 h-20 rounded-full bg-gradient-to-br from-aws-orange to-orange-400 flex items-center justify-center text-white text-2xl font-bold flex-shrink-0">
            {user?.name?.charAt(0).toUpperCase() || "S"}
          </div>
          <div className="flex-1 min-w-0">
            {editing ? (
              <div className="flex items-center gap-2 mb-2">
                <input
                  type="text"
                  value={editName}
                  onChange={(e) => setEditName(e.target.value)}
                  className="text-2xl font-bold text-gray-900 bg-orange-50 border border-orange-300 rounded-lg px-3 py-1 focus:outline-none focus:ring-2 focus:ring-aws-orange"
                  aria-label="Nama lengkap"
                />
                <button
                  onClick={handleSaveName}
                  disabled={savingName}
                  className="p-2 text-green-600 hover:bg-green-50 rounded-lg transition-colors"
                  aria-label="Simpan nama"
                >
                  {savingName ? <Loader2 className="w-4 h-4 animate-spin" /> : <Save className="w-4 h-4" />}
                </button>
                <button
                  onClick={() => { setEditing(false); setEditName(user?.name || ""); }}
                  className="p-2 text-gray-400 hover:bg-gray-100 rounded-lg transition-colors"
                  aria-label="Batal edit"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            ) : (
              <div className="flex items-center gap-2 mb-1">
                <h1 className="text-2xl font-bold text-gray-900">{user?.name}</h1>
                <button
                  onClick={() => { setEditing(true); setEditName(user?.name || ""); }}
                  className="p-1.5 text-gray-400 hover:text-aws-orange hover:bg-orange-50 rounded-lg transition-colors"
                  aria-label="Edit nama"
                >
                  <Edit3 className="w-4 h-4" />
                </button>
              </div>
            )}
            <div className="flex items-center gap-2 text-gray-500 text-sm mb-1">
              <Mail className="w-4 h-4" />
              {user?.email}
            </div>
            <div className="flex items-center gap-2">
              <span className="px-2.5 py-0.5 bg-aws-orange/10 text-aws-orange text-xs font-medium rounded-full">
                SISWA
              </span>
              <span className="flex items-center gap-1 text-xs text-gray-400">
                <Calendar className="w-3 h-3" />
                Bergabung sejak {user?.createdAt ? new Date(user.createdAt).toLocaleDateString("id-ID") : "-"}
              </span>
            </div>
          </div>
        </div>
      </div>

      <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
        {[
          { label: "Total Poin", value: profileStats.totalPoints, icon: <Star className="w-5 h-5 text-yellow-500" />, bg: "bg-yellow-50" },
          { label: "Tugas Selesai", value: `${profileStats.assignmentsCompleted}/${profileStats.assignmentsTotal}`, icon: <FileText className="w-5 h-5 text-green-500" />, bg: "bg-green-50" },
          { label: "Modul Selesai", value: `${profileStats.modulesCompleted}/${profileStats.modulesTotal}`, icon: <BookOpen className="w-5 h-5 text-blue-500" />, bg: "bg-blue-50" },
          { label: "No Hint Hero", value: profileStats.challengesNoHint, icon: <Target className="w-5 h-5 text-purple-500" />, bg: "bg-purple-50" },
          { label: "Jam Belajar", value: `${profileStats.totalLearningHours} jam`, icon: <Clock className="w-5 h-5 text-indigo-500" />, bg: "bg-indigo-50" },
          { label: "Perintah Diketik", value: profileStats.commandsTyped, icon: <Keyboard className="w-5 h-5 text-cyan-500" />, bg: "bg-cyan-50" },
        ].map((stat) => (
          <div key={stat.label} className={cn("rounded-xl p-4 border border-gray-200", stat.bg)}>
            <div className="flex items-center gap-2 mb-2">
              {stat.icon}
              <span className="text-xs text-gray-500">{stat.label}</span>
            </div>
            <p className="text-xl font-bold text-gray-900">{stat.value}</p>
          </div>
        ))}
      </div>

      <div className="bg-white rounded-2xl border border-gray-200 p-6 md:p-8">
        <h2 className="text-lg font-semibold text-gray-900 mb-6 flex items-center gap-2">
          <Award className="w-5 h-5 text-yellow-500" />
          Badge Gallery
        </h2>
        {currentBadges.length > 0 && (
          <div className="mb-8">
            <h3 className="text-sm font-medium text-gray-500 mb-3">Diperoleh ({currentBadges.length})</h3>
            <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6 gap-4">
              {currentBadges.map((badge) => (
                <div key={badge.code} className="bg-gradient-to-br from-amber-50 to-orange-50 rounded-xl border border-amber-200 p-4 text-center hover:shadow-md transition-shadow">
                  <div className="text-3xl mb-2">{badge.icon}</div>
                  <p className="text-sm font-semibold text-gray-900">{badge.name}</p>
                  <p className="text-xs text-gray-500 mt-1">{badge.desc}</p>
                  <p className="text-xs text-amber-600 mt-2 font-medium">
                    {badge.earned ? new Date(badge.earned).toLocaleDateString("id-ID") : "Baru"}
                  </p>
                </div>
              ))}
            </div>
          </div>
        )}
        <div>
          <h3 className="text-sm font-medium text-gray-500 mb-3">
            Belum Diperoleh ({lockedBadges.length})
          </h3>
          <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6 gap-4">
            {lockedBadges.map((badge) => (
              <div key={badge.code} className="bg-gray-50 rounded-xl border border-gray-200 p-4 text-center opacity-60">
                <div className="text-3xl mb-2 grayscale">{badge.icon}</div>
                <p className="text-sm font-semibold text-gray-500">{badge.name}</p>
                <p className="text-xs text-gray-400 mt-1">{badge.desc}</p>
                {badge.progress && (
                  <p className="text-xs text-aws-orange mt-2 font-medium">{badge.progress}</p>
                )}
                {!badge.progress && (
                  <p className="text-xs text-gray-400 mt-2">Belum diperoleh</p>
                )}
              </div>
            ))}
          </div>
        </div>
      </div>

      <div className="bg-white rounded-2xl border border-gray-200 p-6 md:p-8">
        <div className="flex items-center justify-between mb-6">
          <h2 className="text-lg font-semibold text-gray-900 flex items-center gap-2">
            <Trophy className="w-5 h-5 text-yellow-500" />
            Sertifikat Kelulusan
          </h2>
          <button
            onClick={handleDownloadCertificate}
            className="flex items-center gap-2 px-4 py-2 bg-aws-orange text-white rounded-xl text-sm font-medium hover:bg-aws-orange/90 transition-colors"
          >
            <Download className="w-4 h-4" />
            Download PDF
          </button>
        </div>
        {certificates.length === 0 ? (
          <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-4">
            {[
              "Linux Level 1", "Linux Level 2", "Linux Level 3",
              "Linux Level 4", "Linux Level 5",
            ].map((level) => (
              <div key={level} className="flex items-center justify-between p-3 bg-gray-50 rounded-lg border border-gray-200">
                <span className="text-sm text-gray-600">{level}</span>
                <span className="text-xs text-gray-400">Belum</span>
              </div>
            ))}
          </div>
        ) : (
          <div className="space-y-2">
            {certificates.map((cert) => (
              <div key={cert.level} className="flex items-center justify-between p-3 bg-gray-50 rounded-lg border border-gray-200">
                <span className="text-sm font-medium text-gray-700">{cert.level}</span>
                {cert.completed ? (
                  <span className="flex items-center gap-1 text-xs text-green-600">
                    <CheckCircle className="w-3 h-3" />
                    Lulus
                  </span>
                ) : (
                  <span className="text-xs text-gray-400">Belum</span>
                )}
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
