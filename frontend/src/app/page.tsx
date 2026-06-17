"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";
import { useAuthStore } from "@/stores/authStore";
import { Loader2 } from "lucide-react";

export default function HomePage() {
  const router = useRouter();
  const { isAuthenticated, user, isLoading } = useAuthStore();

  useEffect(() => {
    if (typeof window === "undefined") return;
    if (!isAuthenticated || !user) {
      router.replace("/login");
    } else if (user.role === "SISWA") {
      router.replace("/student/dashboard");
    } else if (user.role === "GURU") {
      router.replace("/teacher/dashboard");
    } else {
      router.replace("/admin/dashboard");
    }
  }, [isAuthenticated, user, router]);

  return (
    <div className="min-h-screen aws-gradient flex items-center justify-center">
      <div className="text-center">
        <Loader2 className="w-10 h-10 animate-spin text-white mx-auto mb-4" />
        <p className="text-white/80">Memuat...</p>
      </div>
    </div>
  );
}
