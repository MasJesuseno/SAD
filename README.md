# LAZISMU SAD — Sistem Manajemen Donasi, CRM & HR-Ready (Fase 1)

Migrasi sistem desktop Visual Basic + SQL Server (`db_lazismu`) menjadi aplikasi web modern berbasis **Node.js (Express + TypeScript + Prisma) + MySQL 8.0 + React (Vite + Tailwind CSS)**.

## Struktur Proyek

- `backend/` — REST API Express + TypeScript + Prisma ORM
  - `prisma/schema.prisma` — Skema MySQL Fase 1 (HR-Ready + Snapshot Counter + Rekonsiliasi Mutasi Bank)
  - `sql/ddl_phase1_mysql.sql` — Skrip DDL MySQL standalone siap eksekusi
  - `prisma/seed.ts` — Seed Role, Permission (RBAC), Master Akad PSAK 109, Cabang, Counter & Super Admin default
  - `scripts/migrate-from-mssql.ts` — Skrip migrasi ETL dari SQL Server `db_lazismu` → MySQL `db_lazismu_v2` + laporan rekonsiliasi otomatis
- `frontend/` — Aplikasi Web React + Vite + Tailwind CSS + Recharts

## Cara Menjalankan di Lokal

### 1. Backend API (Port 4000)
```powershell
cd d:\SAD\backend
npm run dev
```

### 2. Frontend Web (Port 5173)
```powershell
cd d:\SAD\frontend
npm run dev
```

Buka browser ke `http://localhost:5173` dan login dengan akun default:
- **Username**: `admin`
- **Password**: `admin123`
- *(Akun migrasi dari `tb_user` lama aktif dengan password default `lazismu2026`)*

## Perintah Penting Backend
- `npm run prisma:push` — Sinkronisasi skema Prisma ke MySQL
- `npm run seed` — Isi ulang master & RBAC bawaan
- `npm run migrate:mssql` — Jalankan migrasi ETL dari SQL Server `db_lazismu`
- `npm run build` — Kompilasi TypeScript production

## Update ke Server Production

### Langsung di terminal server (lewat SSH)
```bash
cd /path/ke/proyek
bash update-server.sh
```
- Skrip menjalankan `git pull`, `npm ci`, generate Prisma, build backend & frontend, lalu restart backend (otomatis lewat PM2 atau systemd bila terdeteksi).
- Opsi: `--path <folder>`, `--branch <nama>`, `--db-push` (sinkronisasi skema database), `--seed` (seed ulang izin role ke bawaan), `--pm2 <nama-app>`, `--service <nama-service>`.
- Untuk pertama kali di server: `git pull && bash update-server.sh`.

### Dari komputer lokal (push + deploy sekaligus)
1. Salin `deploy.env.example` menjadi `deploy.env`, lalu isi host, user SSH, path proyek, dan nama proses PM2/systemd di server.
2. Jalankan dari Git Bash: `bash deploy.sh`
   - Skrip push ke Git, lalu di server menjalankan `git pull`, `npm ci`, generate Prisma, build backend & frontend, dan restart backend.
   - Opsi: `--db-push`, `--seed`, `--no-push` (lewati push Git).
