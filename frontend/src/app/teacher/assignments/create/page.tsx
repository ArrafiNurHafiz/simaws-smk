"use client";

import { useAuthStore } from "@/stores/authStore";
import { useEffect } from "react";
import { useRouter } from "next/navigation";
import AssignmentForm from "@/components/teacher/AssignmentForm";

export default function CreateAssignmentPage() {
  const router = useRouter();
  const { isAuthenticated, token } = useAuthStore();

  useEffect(() => {
    if (!isAuthenticated || !token) router.push("/login");
  }, [isAuthenticated, token, router]);

  if (!isAuthenticated || !token) return null;

  return <AssignmentForm />;
}
