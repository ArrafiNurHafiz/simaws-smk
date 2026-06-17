"use client";

import { usePathname } from "next/navigation";
import Link from "next/link";
import { useAuthStore } from "@/stores/authStore";
import { useAppStore } from "@/stores/appStore";
import { cn } from "@/lib/utils";
import {
  LayoutDashboard,
  Cloud,
  Users,
  School,
  BookOpen,
  FileCheck,
  Terminal,
  Settings,
  Award,
  Bell,
  ChevronLeft,
  ChevronRight,
  Server,
  Database,
  Code,
  Layers,
  BarChart3,
  Radio,
  HelpCircle,
  LogOut,
  HardDrive,
  Shield,
  Network,
  FunctionSquare,
  Activity,
  MessageSquare,
  UserCircle,
  FileText,
} from "lucide-react";

export default function Sidebar() {
  const pathname = usePathname();
  const { user } = useAuthStore();
  const { sidebarOpen, toggleSidebar } = useAppStore();

  const isAdmin = user?.role === "SUPERADMIN";
  const isTeacher = user?.role === "GURU";
  const isStudent = user?.role === "SISWA";

  const teacherItems = [
    { label: "Dashboard", href: "/teacher/dashboard", icon: <LayoutDashboard className="w-5 h-5" /> },
    { label: "Tugas", href: "/teacher/assignments", icon: <FileCheck className="w-5 h-5" /> },
    { label: "Modul", href: "/teacher/modules", icon: <BookOpen className="w-5 h-5" /> },
  ];

  const adminItems = [
    { label: "Dashboard", href: "/admin/dashboard", icon: <LayoutDashboard className="w-5 h-5" /> },
    { label: "Pengguna", href: "/admin/users", icon: <Users className="w-5 h-5" /> },
    { label: "Kelas", href: "/admin/classes", icon: <School className="w-5 h-5" /> },
    { label: "Modul", href: "/admin/modules", icon: <BookOpen className="w-5 h-5" /> },
    { label: "Tugas", href: "/admin/assignments", icon: <FileCheck className="w-5 h-5" /> },
    { label: "Monitoring", href: "/admin/monitoring", icon: <Radio className="w-5 h-5" /> },
    { label: "Laporan", href: "/admin/reports", icon: <BarChart3 className="w-5 h-5" /> },
  ];

  const studentMainMenu = [
    { label: "Dashboard", href: "/student/dashboard", icon: <LayoutDashboard className="w-5 h-5" /> },
    { label: "Kelas Saya", href: "/student/classes", icon: <School className="w-5 h-5" /> },
    { label: "Modul Belajar", href: "/student/modules", icon: <BookOpen className="w-5 h-5" /> },
    { label: "Tugas", href: "/student/assignments", icon: <FileCheck className="w-5 h-5" /> },
  ];

  const studentAwsMenu = [
    { label: "S3", href: "/student/aws/s3", icon: <HardDrive className="w-5 h-5" /> },
    { label: "EC2", href: "/student/aws/ec2", icon: <Server className="w-5 h-5" /> },
    { label: "IAM", href: "/student/aws/iam", icon: <Shield className="w-5 h-5" /> },
    { label: "VPC", href: "/student/aws/vpc", icon: <Network className="w-5 h-5" /> },
    { label: "RDS", href: "/student/aws/rds", icon: <Database className="w-5 h-5" /> },
    { label: "Lambda", href: "/student/aws/lambda", icon: <FunctionSquare className="w-5 h-5" /> },
    { label: "CloudWatch", href: "/student/aws/cloudwatch", icon: <Activity className="w-5 h-5" /> },
    { label: "SQS/SNS", href: "/student/aws/sqs", icon: <MessageSquare className="w-5 h-5" /> },
  ];

  const studentOtherMenu = [
    { label: "Belajar Linux", href: "/student/linux", icon: <Terminal className="w-5 h-5" /> },
    { label: "Profil", href: "/student/profile", icon: <UserCircle className="w-5 h-5" /> },
  ];

  const commonItems = [
    { label: "Notifikasi", href: "/notifications", icon: <Bell className="w-5 h-5" /> },
    { label: "Pengaturan", href: "/settings", icon: <Settings className="w-5 h-5" /> },
    { label: "Bantuan", href: "/help", icon: <HelpCircle className="w-5 h-5" /> },
  ];

  function renderNavItem(item: { label: string; href: string; icon: React.ReactNode }) {
    const isActive = pathname === item.href || pathname.startsWith(item.href + "/");
    return (
      <Link
        key={item.href}
        href={item.href}
        className={cn(
          "flex items-center gap-3 px-3 py-2.5 rounded-lg transition-colors",
          isActive
            ? "bg-aws-orange/10 text-aws-orange"
            : "text-white/60 hover:text-white hover:bg-white/5",
          !sidebarOpen && "justify-center px-2"
        )}
        title={!sidebarOpen ? item.label : undefined}
        aria-label={item.label}
      >
        {item.icon}
        {sidebarOpen && <span className="text-sm font-medium">{item.label}</span>}
      </Link>
    );
  }

  function renderSectionHeader(label: string) {
    if (!sidebarOpen) return null;
    return (
      <p className="px-3 pt-4 pb-1 text-xs font-semibold uppercase tracking-wider text-gray-400">
        {label}
      </p>
    );
  }

  return (
    <aside
      className={cn(
        "fixed left-0 top-0 h-screen bg-aws-dark z-40 transition-all duration-300 flex flex-col",
        sidebarOpen ? "w-64" : "w-16"
      )}
    >
      <div className="flex items-center h-16 px-4 border-b border-white/10">
        <div className="flex items-center gap-3 min-w-0">
          <div className="w-8 h-8 bg-aws-orange rounded-lg flex items-center justify-center flex-shrink-0">
            <Cloud className="w-5 h-5 text-white" />
          </div>
          {sidebarOpen && (
            <span className="text-white font-bold text-lg truncate">SIMAWS</span>
          )}
        </div>
        <button
          onClick={toggleSidebar}
          className="ml-auto text-white/50 hover:text-white transition-colors flex-shrink-0"
          aria-label={sidebarOpen ? "Ciutkan sidebar" : "Perluas sidebar"}
        >
          {sidebarOpen ? <ChevronLeft className="w-5 h-5" /> : <ChevronRight className="w-5 h-5" />}
        </button>
      </div>

      <nav className="flex-1 overflow-y-auto py-4 px-2 space-y-1">
        {isAdmin && (
          <div className={cn("px-3 py-2", !sidebarOpen && "hidden")}>
            <p className="text-xs font-semibold text-gray-400 uppercase tracking-wider mb-2">
              Admin
            </p>
          </div>
        )}

        {isAdmin && adminItems.map(renderNavItem)}

        {isAdmin && <div className="border-t border-white/10 my-2" />}

        {isTeacher && (
          <div className={cn("px-3 py-2", !sidebarOpen && "hidden")}>
            <p className="text-xs font-semibold text-gray-400 uppercase tracking-wider mb-2">
              Guru
            </p>
          </div>
        )}

        {isTeacher && teacherItems.map(renderNavItem)}

        {isTeacher && <div className="border-t border-white/10 my-2" />}

        {isStudent && renderSectionHeader("Menu")}
        {isStudent && studentMainMenu.map(renderNavItem)}

        {isStudent && renderSectionHeader("AWS Console")}
        {isStudent && studentAwsMenu.map(renderNavItem)}

        {isStudent && renderSectionHeader("Lainnya")}
        {isStudent && studentOtherMenu.map(renderNavItem)}

        {isStudent && <div className="border-t border-white/10 my-2" />}

        {commonItems.map(renderNavItem)}
      </nav>

      <div className="border-t border-white/10 p-3">
        <button
          onClick={() => useAuthStore.getState().logout()}
          className={cn(
            "flex items-center gap-3 w-full px-3 py-2.5 rounded-lg text-white/60 hover:text-red-400 hover:bg-white/5 transition-colors",
            !sidebarOpen && "justify-center px-2"
          )}
          title={!sidebarOpen ? "Keluar" : undefined}
          aria-label="Keluar"
        >
          <LogOut className="w-5 h-5" />
          {sidebarOpen && <span className="text-sm font-medium">Keluar</span>}
        </button>
      </div>
    </aside>
  );
}
