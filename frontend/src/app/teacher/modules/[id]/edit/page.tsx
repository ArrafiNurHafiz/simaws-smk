"use client";

import { useAuthStore } from "@/stores/authStore";
import { useEffect } from "react";
import { useRouter, useParams } from "next/navigation";
import ModuleForm from "@/components/teacher/ModuleForm";

export default function EditModulePage() {
  const router = useRouter();
  const params = useParams();
  const { isAuthenticated, token } = useAuthStore();

  useEffect(() => {
    if (!isAuthenticated || !token) router.push("/login");
  }, [isAuthenticated, token, router]);

  if (!isAuthenticated || !token) return null;

  return <ModuleForm moduleId={params.id as string} />;
}
