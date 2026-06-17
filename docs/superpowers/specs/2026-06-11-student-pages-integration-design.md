# Student Pages Integration Design

## Overview
Fix and integrate student pages (classes, assignments, modules, dashboard) to use real database data shared across student, teacher, and admin roles.

## Phase 1: Class Detail Page

### Backend
- New endpoint: `GET /api/classes/:id/student` (authenticated, SISWA)
  Returns: class info, teacher, members list, assignments with student's submission status, modules with student's progress, completion counts
- Fix `GET /api/classes/my` to include module counts and teacher name consistently

### Frontend: `/student/classes/[id]/page.tsx`
- Full page replacing placeholder
- Header: class name, teacher, code, member count
- Progress ringkasan bar (completed assignments / total)
- Tabs:
  - **Tugas**: list assignments in this class with status (belum/selesai/terlambat) + score
  - **Modul**: list modules with progress bars
  - **Anggota**: list member names and avatars
- "Kembali" link to `/student/classes`

## Phase 2: Assignments Page

### Backend
- New endpoint: `GET /api/student/assignments` (authenticated, SISWA)
  Returns assignments from student's classes with submission status, score, deadline info
- New endpoint: `POST /api/student/assignments/:id/submit` (authenticated, SISWA)
  Creates/updates submission record

### Frontend: `/student/assignments/page.tsx`
- Real data from `/api/student/assignments`
- Fix type labels: DB types (`ESSAY`, `PRACTICE`, `AWS_SERVICE`) mapped to readable labels
- Each assignment card shows: type badge, title, points, deadline, time limit, status, score
- Click opens detail modal with description + submit button
- Submit button creates a submission record
- Filter tabs: Semua, Belum, Selesai, Terlambat (from real status)
- Sort: deadline, points, status

## Phase 3: Modules Page

### Backend
- New endpoint: `GET /api/student/modules` (authenticated, SISWA)
  Returns modules from student's classes with progress, locked status (prerequisite check)
- Module model doesn't have `type` field - derive from content/assignments

### Frontend: `/student/modules/page.tsx`
- Levels dynamic from DB (no hardcoded LEVELS)
- Module cards show: title, description, progress bar, completion status
- Locked/unlocked based on prerequisite from DB
- Click opens module content (link to module content page or inline)
- Filter by class (same as current)

## Phase 4: Dashboard

### Backend: Fix `/api/student/dashboard`
- Real streak calculation from consecutive submission days
- Populate activity titles from assignment titles (not submission IDs)
- Include recent modules and achievements in activities
- Resource usage from actual DB counts

### Frontend: `/student/dashboard/page.tsx`
- Fix activity display to show real titles
- Add streak logic
- Better progress area grouping
- Notifications from real notification system
