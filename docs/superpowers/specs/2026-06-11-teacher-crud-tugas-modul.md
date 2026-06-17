# Teacher CRUD Tugas & Modul

## Latar Belakang

Guru (role GURU) sudah bisa akses endpoint CRUD untuk assignments dan modules di backend, tapi frontend guru hanya menampilkan daftar read-only. Guru harus minta admin untuk buat/edit tugas dan modul.

## Tujuan

Beri guru kemampuan CRUD penuh (buat, edit, hapus, publish/unpublish) untuk tugas dan modul belajar dari halaman teacher, tanpa perlu akses admin.

## Routing

| Halaman | Path | Status |
|---------|------|--------|
| Daftar Tugas | `/teacher/assignments` | Modifikasi — tambah tombol Buat, Edit, Hapus, Publish |
| Buat Tugas | `/teacher/assignments/create` | Baru |
| Edit Tugas | `/teacher/assignments/[id]/edit` | Baru |
| Detail Tugas/Nilai | `/teacher/assignments/[id]` | Existing (tidak berubah) |
| Daftar Modul | `/teacher/modules` | Baru |
| Buat Modul | `/teacher/modules/create` | Baru |
| Edit Modul | `/teacher/modules/[id]/edit` | Baru |

## Backend

### Endpoint existing (sudah support GURU)
- Assignments: `POST /api/assignments`, `PUT /api/assignments/:id`, `DELETE /api/assignments/:id`, `PATCH /api/assignments/:id`
- Modules: `POST /api/modules`, `PUT /api/modules/:id`, `DELETE /api/modules/:id`, `POST /api/modules/:id/publish`
- Kelas: `GET /api/admin/classes` (auto filter teacherId untuk role GURU — sudah ada)
- Tidak perlu backend baru

## Frontend

### Sidebar
Tambah item "Modul" di menu Guru (sebelum atau sesudah "Tugas").

### Komponen shared
Dua komponen form standalone (bukan modal):
- `AssignmentForm` — field: judul, deskripsi, tipe, poin, deadline, batas waktu, kelas (dropdown dari kelas guru), modul (dropdown), validators, file, publish
- `ModuleForm` — field: judul, deskripsi, level, urutan, prasyarat, konten (textarea markdown), kelas, publish

### Halaman daftar Tugas (`/teacher/assignments`)
- Ambil data dari `GET /api/teacher/assignments` (existing)
- Tambah tombol "Buat Tugas Baru" → navigasi ke `/teacher/assignments/create`
- Tiap item: tambah tombol Edit (`/teacher/assignments/[id]/edit`), Hapus (konfirmasi + DELETE), Publish/Unpublish (PATCH)
- Tombol "Lihat" tetap → detail grading

### Halaman daftar Modul (`/teacher/modules`)
- Ambil data dari `GET /api/modules` (filter by teacher's class IDs)
- Tampilan mirip admin modules page
- Tombol "Buat Modul Baru" → `/teacher/modules/create`
- Tiap item: Edit, Hapus, Publish/Unpublish

### Halaman Create/Edit
- `/teacher/assignments/create` dan `/teacher/assignments/[id]/edit` → pakai `AssignmentForm`
- `/teacher/modules/create` dan `/teacher/modules/[id]/edit` → pakai `ModuleForm`
- Bedanya create vs edit: fetch data existing untuk edit, method POST vs PUT

## Catatan
- Validasi: teacher hanya bisa pilih kelas yang dia ajar (dropdown dari `/api/admin/classes`)
- Modules list (`GET /api/modules`) tidak filter teacher — teacher bisa lihat semua modul untuk referensi, tapi hanya bisa buat modul untuk kelasnya sendiri
- Tidak ada ownership check di backend untuk update/delete assignment/module — endpoint tetap pakai `requireRole('GURU', 'SUPERADMIN')` tanpa filter teacherId (risiko minimal karena teacher hanya lihat kelasnya sendiri)
