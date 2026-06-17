<div align="center">

# SIMAWS-SMK

### Sistem Simulasi AWS untuk Sekolah Menengah Kejuruan

Platform pembelajaran interaktif yang mensimulasikan layanan AWS bagi siswa SMK, dilengkapi terminal Linux real-time, auto-grading, dan monitoring dash

[![License](https://img.shields.io/badge/license-MIT-blue.svg)](LICENSE)
[![TypeScript](https://img.shields.io/badge/TypeScript-5.3-blue.svg)](https://www.typescriptlang.org/)
[![Next.js](https://img.shields.io/badge/Next.js-14-black.svg)](https://nextjs.org/)
[![Prisma](https://img.shields.io/badge/Prisma-5.10-2D3748.svg)](https://www.prisma.io/)

</div>

---

## Arsitektur

```
┌─────────────────────────────────────────────────────────┐
│                      Nginx (8080)                        │
│                  Reverse Proxy + SSL                     │
└──────────┬────────────────────────┬─────────────────────┘
           │                        │
    ┌──────▼──────┐          ┌──────▼──────┐
    │   Frontend   │          │   Backend    │
    │  Next.js 14  │◄────────►│  Express.js  │
    │   (3001)     │          │    (3000)    │
    └─────────────┘          └──────┬──────┘
                                    │
         ┌──────────┬───────────┬───┴────┬──────────┐
         │          │           │        │          │
    ┌────▼───┐ ┌────▼───┐ ┌────▼──┐ ┌───▼───┐ ┌───▼────┐
    │Postgres│ │ Redis  │ │ MinIO │ │LocalStack│ │Docker │
    │  (5432)│ │ (6380) │ │(9000) │ │ (4566) │ │  API   │
    └────────┘ └────────┘ └───────┘ └────────┘ └────────┘
                                                    │
                                    ┌───────────────▼───────────────┐
                                    │      Linux Containers         │
                                    │   (Terminal Siswa per sesi)   │
                                    └───────────────────────────────┘

    ┌──────────────┐    ┌──────────────┐
    │  Prometheus   │───►│   Grafana     │
    │   (9090)      │    │   (3002)      │
    └──────────────┘    └──────────────┘
```

## Fitur Utama

### Bagi Siswa
- **Modul Pembelajaran** — materi bertingkat dengan prerequisite
- **Tugas Auto-Grading** — essay, pilihan ganda, praktik, layanan AWS
- **Terminal Linux** — sesi interaktif via WebSocket (xterm.js)
- **Simulasi AWS** — EC2, S3, Lambda, SQS, IAM, VPC, RDS, CloudWatch
- **Progress Tracking** — status per modul dan nilai kumulatif
- **Achievement System** — badge untuk pencapaian tertentu

### Bagi Guru
- **Manajemen Kelas** — buat kelas, undang siswa via kode
- **CRUD Modul & Tugas** — buat, edit, publikasikan materi dan tugas
- **Auto-Grading** — validator otomatis berdasarkan rule yang ditentukan
- **Monitoring Siswa** — lihat progress dan submission siswa

### Bagi Admin
- **User Management** — CRUD pengguna dengan role-based access
- **Monitoring Infrastruktur** — Grafana dashboard + Prometheus metrics
- **Audit Logging** — semua aktivitas tercatat

## Tech Stack

| Layer | Teknologi |
|-------|-----------|
| **Frontend** | Next.js 14, TypeScript, Tailwind CSS, Radix UI, xterm.js, Zustand |
| **Backend** | Express.js, TypeScript, Prisma ORM, Socket.io, Zod |
| **Database** | PostgreSQL 15, Redis 7 |
| **Storage** | MinIO (S3-compatible) |
| **AWS Simulation** | LocalStack 3.0 (Lambda, SQS, SNS, CloudWatch) |
| **Container** | Docker, Dockerode (terminal siswa) |
| **Reverse Proxy** | Nginx |
| **Monitoring** | Prometheus + Grafana |

## Struktur Proyek

```
simaws-smk/
├── backend/
│   ├── src/
│   │   ├── controllers/      # Request handlers
│   │   ├── services/         # Business logic
│   │   ├── routes/           # API routes
│   │   ├── middleware/       # Auth, audit, error handling
│   │   ├── websocket/        # Terminal WebSocket handler
│   │   ├── lib/              # Prisma client, Redis client
│   │   └── utils/            # Logger, error helpers
│   ├── prisma/
│   │   ├── schema.prisma     # Database schema
│   │   └── seed.ts           # Initial data seeder
│   └── Dockerfile
├── frontend/
│   ├── src/
│   │   ├── app/              # Next.js App Router pages
│   │   │   ├── admin/        # Admin dashboard
│   │   │   ├── teacher/      # Guru dashboard
│   │   │   ├── student/      # Siswa dashboard
│   │   │   └── (auth)/       # Login, Register
│   │   ├── components/       # Reusable UI components
│   │   ├── stores/           # Zustand state management
│   │   └── lib/              # Utility functions
│   └── Dockerfile
├── nginx/                    # Nginx config + SSL
├── data/                     # Persistent data
├── docs/                     # Design specs & research
├── docker-compose.yml
└── .env.example
```

## Database Schema

```
┌─────────┐     ┌──────────┐     ┌───────────┐
│  Users   │────►│  Classes  │────►│  Modules   │
│          │     │           │     │            │
│ role:    │     │ teacherId │     │ level      │
│ SUPERADM │     │ code      │     │ order      │
│ GURU     │     └──────────┘     │ prerequisite│
│ SISWA    │          │           └────────────┘
└────┬────┘          │                │
     │          ┌────▼────┐     ┌─────▼──────┐
     │          │ ClassMember│   │ Assignments │
     │          └──────────┘     │            │
     │                           │ type:      │
     ├──── Submissions ◄─────────│ ESSAY      │
     ├──── Progress              │ MULTIPLE_  │
     ├──── LinuxSessions         │ CHOICE     │
     ├──── AwsResources          │ PRACTICE   │
     ├──── Achievements          │ AWS_SERVICE│
     ├──── Notifications         └────────────┘
     ├──── AuditLogs
     └──── PasteAttempts
```

## Getting Started

### Prerequisites

- [Docker](https://docs.docker.com/get-docker/) >= 20.10
- [Docker Compose](https://docs.docker.com/compose/install/) >= 2.0
- Git

### Instalasi

```bash
# Clone repo
git clone https://github.com/username/simaws-smk.git
cd simaws-smk

# Copy environment config
cp .env.example .env

# Jalankan semua services
docker compose up -d --build

# Seed database
docker compose exec app-backend npx prisma db push
docker compose exec app-backend npx tsx prisma/seed.ts
```

### Akses

| Service | URL |
|---------|-----|
| **Frontend** | http://localhost:3001 |
| **Backend API** | http://localhost:3000/api |
| **Nginx** | http://localhost:8080 |
| **Grafana** | http://localhost:3002 |
| **Prometheus** | http://localhost:9090 |
| **MinIO Console** | http://localhost:9001 |

### Default Akun

| Role | Email | Password |
|------|-------|----------|
| Admin | admin@simaws.id | admin123 |
| Guru | guru@simaws.id | guru123 |
| Siswa | siswa@simaws.id | siswa123 |

## API Endpoints

### Auth
| Method | Endpoint | Description |
|--------|----------|-------------|
| POST | `/api/auth/login` | Login |
| POST | `/api/auth/register` | Register |
| POST | `/api/auth/refresh` | Refresh token |

### Classes
| Method | Endpoint | Description |
|--------|----------|-------------|
| GET | `/api/classes` | List all classes |
| POST | `/api/classes` | Create class (guru) |
| POST | `/api/classes/join` | Join class via code (siswa) |

### Modules
| Method | Endpoint | Description |
|--------|----------|-------------|
| GET | `/api/modules` | List modules |
| POST | `/api/modules` | Create module (guru) |
| PUT | `/api/modules/:id` | Update module |
| DELETE | `/api/modules/:id` | Delete module |

### Assignments
| Method | Endpoint | Description |
|--------|----------|-------------|
| GET | `/api/assignments` | List assignments |
| POST | `/api/assignments` | Create assignment (guru) |
| POST | `/api/assignments/:id/submit` | Submit assignment (siswa) |

### AWS Services (Simulasi)
| Method | Endpoint | Description |
|--------|----------|-------------|
| GET/POST | `/api/aws/ec2/*` | EC2 simulation |
| GET/POST | `/api/aws/s3/*` | S3 simulation |
| GET/POST | `/api/aws/lambda/*` | Lambda simulation |
| GET/POST | `/api/aws/sqs/*` | SQS simulation |
| GET/POST | `/api/aws/iam/*` | IAM simulation |
| GET/POST | `/api/aws/vpc/*` | VPC simulation |
| GET/POST | `/api/aws/rds/*` | RDS simulation |
| GET/POST | `/api/aws/cloudwatch/*` | CloudWatch simulation |

### Terminal
| Method | Endpoint | Description |
|--------|----------|-------------|
| WS | `/ws/terminal` | Real-time terminal session |

## Development

```bash
# Jalankan tanpa Docker (development mode)

# Backend
cd backend
cp ../.env .env
npm install
npx prisma generate
npm run dev

# Frontend (terminal terpisah)
cd frontend
npm install
npm run dev
```

## Monitoring

Prometheus mengumpulkan metrics dari backend, lalu Grafana menampilkannya dalam dashboard. Akses Grafana di `http://localhost:3002` dengan kredensial yang terdapat di `.env`.

## Environment Variables

Lihat [`.env.example`](.env.example) untuk daftar lengkap konfigurasi yang tersedia.

## License

MIT License — lihat [LICENSE](LICENSE) untuk detail.

---

<div align="center">

Dibuat untuk Lomba ITDP SMK

</div>
