"use client";

import { useState } from "react";
import { ArrowLeft, ChevronDown, BookOpen, Server, Terminal, FileCheck, Cloud, HelpCircle } from "lucide-react";
import Link from "next/link";
import { cn } from "@/lib/utils";

const faqs = [
  {
    category: "Umum",
    icon: <HelpCircle className="w-5 h-5 text-blue-500" />,
    items: [
      { q: "Apa itu SIMAWS?", a: "SIMAWS (Simulasi AWS) adalah platform pembelajaran interaktif untuk belajar layanan cloud AWS dan sistem operasi Linux. Dibuat khusus untuk siswa SMK jurusan RPL dan TKJ." },
      { q: "Bagaimana cara memulai?", a: "Setelah login, kamu bisa mulai dari Modul Belajar untuk mempelajari materi secara bertahap. Kerjakan tugas yang diberikan guru dan praktik langsung di laboratorium Linux/AWS." },
      { q: "Apa perbedaan role?", a: "SISWA bisa mengakses modul, tugas, lab Linux, dan simulasi AWS. GURU bisa mengelola kelas, tugas, dan menilai. SUPERADMIN memiliki akses penuh ke semua fitur manajemen." },
    ],
  },
  {
    category: "Modul & Tugas",
    icon: <BookOpen className="w-5 h-5 text-green-500" />,
    items: [
      { q: "Bagaimana cara mengerjakan tugas?", a: "Buka halaman Tugas, pilih tugas yang tersedia. Klik 'Kumpulkan Tugas' untuk mengirimkan jawaban. Tugas tipe Praktik akan diperiksa otomatis oleh sistem." },
      { q: "Apa arti status tugas?", a: "Tertunda: belum dikerjakan. Terkumpul: sudah dikirim. Dinilai: sudah diberi skor oleh guru. Terlambat: dikirim setelah deadline." },
      { q: "Kenapa modul terkunci?", a: "Modul terkunci karena modul prasyarat sebelumnya harus diselesaikan dulu. Selesaikan modul sebelumnya untuk membuka modul berikutnya." },
    ],
  },
  {
    category: "Laboratorium Linux",
    icon: <Terminal className="w-5 h-5 text-purple-500" />,
    items: [
      { q: "Bagaimana cara menggunakan terminal?", a: "Buka halaman Belajar Linux, buat sesi baru. Terminal akan terhubung ke container Linux virtual. Kamu bisa menjalankan perintah Linux langsung di browser." },
      { q: "Apa itu Linux Level?", a: "Level Linux adalah tantangan bertahap untuk belajar perintah Linux dari dasar hingga lanjutan. Setiap level memiliki petunjuk dan validasi otomatis." },
    ],
  },
  {
    category: "Simulasi AWS",
    icon: <Cloud className="w-5 h-5 text-orange-500" />,
    items: [
      { q: "Layanan AWS apa saja yang bisa dicoba?", a: "Kamu bisa mencoba EC2 (server virtual), S3 (penyimpanan), Lambda (fungsi), VPC (jaringan), RDS (database), IAM (keamanan), CloudWatch (monitoring), dan SQS/SNS (antrian pesan)." },
      { q: "Apakah ini AWS asli?", a: "Tidak. SIMAWS adalah simulator yang mensimulasikan perilaku AWS. Kamu bisa belajar konsep dan praktik tanpa biaya AWS sesungguhnya." },
    ],
  },
  {
    category: "Profil & Pengaturan",
    icon: <Server className="w-5 h-5 text-gray-500" />,
    items: [
      { q: "Bagaimana cara mengganti nama?", a: "Buka halaman Profil, klik 'Edit Profil'. Kamu bisa mengganti nama dan foto profil." },
      { q: "Apa itu sertifikat?", a: "Setelah menyelesaikan semua modul di suatu level, kamu akan mendapatkan sertifikat kelulusan yang bisa diunduh dari halaman Profil." },
      { q: "Bagaimana cara keluar?", a: "Klik ikon keluar di sidebar atau gunakan menu pengaturan untuk logout." },
    ],
  },
  {
    category: "Penilaian",
    icon: <FileCheck className="w-5 h-5 text-red-500" />,
    items: [
      { q: "Bagaimana cara melihat nilai?", a: "Nilai tugas bisa dilihat di halaman Tugas. Nilai rata-rata keseluruhan ada di Dashboard." },
      { q: "Siapa yang menilai tugas?", a: "Tugas tipe Praktik dan Pilihan Ganda diperiksa otomatis. Tugas Essay dan Layanan AWS dinilai manual oleh guru." },
    ],
  },
];

export default function HelpPage() {
  const [openIndex, setOpenIndex] = useState<number | null>(null);
  const [openCategory, setOpenCategory] = useState<string | null>(null);

  return (
    <div className="max-w-4xl mx-auto space-y-8">
      <div className="flex items-center gap-4">
        <Link href="/" className="p-2 hover:bg-gray-100 rounded-lg transition-colors">
          <ArrowLeft className="w-5 h-5" />
        </Link>
        <div>
          <h1 className="text-2xl font-bold text-gray-900">Bantuan</h1>
          <p className="text-gray-500 mt-1">Panduan menggunakan platform SIMAWS</p>
        </div>
      </div>

      {faqs.map((category) => (
        <div key={category.category} className="bg-white rounded-xl border border-gray-200 overflow-hidden">
          <button onClick={() => setOpenCategory(openCategory === category.category ? null : category.category)}
            className="w-full flex items-center gap-3 px-6 py-4 hover:bg-gray-50 transition-colors">
            {category.icon}
            <h2 className="text-lg font-semibold text-gray-900 flex-1 text-left">{category.category}</h2>
            <ChevronDown className={cn("w-5 h-5 text-gray-400 transition-transform", openCategory === category.category && "rotate-180")} />
          </button>
          {openCategory === category.category && (
            <div className="border-t border-gray-100">
              {category.items.map((item, i) => (
                <div key={i}>
                  <button onClick={() => setOpenIndex(openIndex === i ? null : i)}
                    className="w-full flex items-center justify-between px-6 py-3.5 hover:bg-gray-50 transition-colors text-left">
                    <span className="text-sm font-medium text-gray-700">{item.q}</span>
                    <ChevronDown className={cn("w-4 h-4 text-gray-300 transition-transform flex-shrink-0 ml-4", openIndex === i && "rotate-180")} />
                  </button>
                  {openIndex === i && (
                    <div className="px-6 pb-4">
                      <p className="text-sm text-gray-500 leading-relaxed">{item.a}</p>
                    </div>
                  )}
                </div>
              ))}
            </div>
          )}
        </div>
      ))}
    </div>
  );
}
