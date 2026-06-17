"use client";

import { useAuthStore } from "@/stores/authStore";
import { useEffect } from "react";
import { useRouter, useParams } from "next/navigation";
import AssignmentForm from "@/components/teacher/AssignmentForm";

export default function EditAssignmentPage() {
  const router = useRouter();
  const params = useParams();
  const { isAuthenticated, token } = useAuthStore();

  useEffect(() => {
    if (!isAuthenticated || !token) router.push("/login");
  }, [isAuthenticated, token, router]);

  if (!isAuthenticated || !token) return null;

  return <AssignmentForm assignmentId={params.id as string} />;
}
