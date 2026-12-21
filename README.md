# BayarenRek!

> **"Tak Talangi Sek, Tapi Bayaren Rek!"**

**BayarenRek!** adalah aplikasi web *Split Bill & Group Expense Manager* full-stack untuk mencatat patungan nongkrong, anak kos, maupun liburan bareng teman secara transparan. Aplikasi ini mendukung pembagian tagihan rata (`EQUAL`) dan per item (`ITEMIZED`) lengkap dengan pajak, servis, dan diskon yang akurat per rupiah, scan struk otomatis berbasis AI OCR, penyederhanaan utang otomatis, potong utang silang lintas event (**Offset**), notifikasi 3 kanal (in-app, email, Web Push), serta panel **Admin Website**.

- **Live Demo (Production):** [https://bayarenrek.vercel.app](https://bayarenrek.vercel.app)
- **Video Demo & Presentasi:** [Tonton di YouTube](https://youtu.be/i_m9yhCjPbA) (`https://youtu.be/i_m9yhCjPbA`)

---

## Ide Proyek & Masalah yang Diselesaikan

Saat makan bareng, patungan kos, atau liburan bersama, pencatatan siapa menalangi apa sering berantakan di chat grup. Menghitung pajak/servis dan diskon secara proporsional per item rawan selisih pembulatan, sementara utang silang antar dua acara berbeda membuat orang harus transfer bolak-balik.

**BayarenRek!** menyelesaikan masalah tersebut dengan:
- Perhitungan uang berbasis bilangan bulat Rupiah (`Int`) yang menjamin `sum(shares) === totalAmount` tanpa selisih koma.
- Scan struk foto otomatis berbasis Donut OCR agar daftar item cepat terisi tanpa ketik manual dari nol.
- Penyederhanaan utang otomatis per event (*greedy matching*) dan fitur **Offset** atomik lintas event agar utang-piutang timbal balik bisa saling memotong dalam satu konfirmasi.
- Transparansi penuh dengan bukti transfer terproteksi, kunci edit saat ada pelunasan, serta pengingat santai otomatis via email dan Web Push.

---

## Fitur Utama

- **Autentikasi Aman Berbasis `httpOnly` Cookie & OTP Email:**
  - Registrasi 2 langkah dengan verifikasi **OTP 6-digit email** (masa berlaku 10 menit, cooldown 60 detik, maksimal 5 percobaan, hash HMAC-SHA256 dengan `timingSafeEqual`).
  - Login fleksibel menggunakan **email atau username** (`@username`), dilengkapi **Lupa Password 2 langkah via OTP email** (`/forgot-password`) yang otomatis mencabut semua sesi lama.
  - Access token (15 menit) & refresh token (7 hari, hash SHA-256 di database) dalam `httpOnly` cookie (`SameSite=Lax`, tanpa `localStorage`), **refresh token rotation**, **reuse detection** (otomatis mencabut seluruh `familyId`), *single-flight refresh* di frontend, dan deep-link redirect (`/login?next=...`).
  - Proteksi keamanan berlapis: `helmet`, CORS ketat (`WEB_ORIGIN`), `OriginGuard` (CSRF defense), `@nestjs/throttler`, global `ValidationPipe`, sanitasi teks HTML, dan 100% Prisma ORM.
- **Pertemanan, Grup Patungan & Verifikasi Undangan (Group RBAC):**
  - Pencarian pengguna dengan filter privasi ketat (email hanya terlihat untuk teman yang sudah `ACCEPTED`).
  - Permintaan pertemanan (`PENDING`, `ACCEPTED`, `REJECTED`) dengan *auto-accept* untuk permintaan timbal-balik.
  - Manajemen grup (`ADMIN` & `MEMBER`), tambah anggota dari **friend picker dropdown** (langsung masuk untuk teman) atau **live search autocomplete** (mengirim **undangan grup** `GroupInvitation` untuk non-teman agar diterima/ditolak lebih dulu), fitur **Transfer Admin**, serta kunci keluar/hapus anggota saat saldo belum lunas (`409`).
- **Event, Split Bill (`EQUAL` & `ITEMIZED`) & Upload Struk:**
  - Banyak pembayar dalam satu event, pembagian rata atau per item dengan distribusi pajak/servis dan diskon proporsional menggunakan **Largest Remainder Method**.
  - Upload foto struk terproteksi (dukungan kamera belakang mobile & auto-kompresi di frontend), validasi ekstensi, MIME, batas 2MB (`413`), serta verifikasi **magic bytes** di backend, disajikan lewat endpoint terproteksi `GET /files/*`.
  - Kunci edit/hapus pengeluaran (`409`) apabila sudah ada pelunasan `PENDING_CONFIRMATION` atau `CONFIRMED`.
- **Auto-Scan Struk Belanja (OCR Service):**
  - Microservice Python FastAPI menggunakan `naver-clova-ix/donut-base-finetuned-cord-v2` (dengan mode lokal deterministik `OCR_MOCK=true`), lengkap dengan preprocessing **EXIF transpose, auto-deskew, auto-crop**, fallback orientasi otomatis, dan tombol rotasi gambar di UI scanner sebelum mengisi form review yang dapat diedit.
- **Saldo, Penyederhanaan Utang & Offset Silang Lintas Event:**
  - Rumus saldo bersih `net = totalPaid - totalOwed + settledOut - settledIn` (hanya menghitung pelunasan `CONFIRMED`) dan rekomendasi transfer minimal (*greedy matching*).
  - Halaman **Utang Saya** (`/debts`) lintas grup, pelunasan `TRANSFER` dengan bukti pembayaran terproteksi, **Offset** ("Bayar dengan Sisa Utang") atomik lintas 2 event dalam satu transaksi database, serta perubahan status event otomatis ke `SETTLED` (`LUNAS`) + animasi konfeti.
- **Notifikasi 3 Kanal & Cron Pengingat Santai:**
  - Notifikasi in-app (lonceng navbar & `/notifications`), email HTML dengan tombol tautan langsung (*deep-link*) via Nodemailer, serta Web Push via VAPID + Service Worker (`/sw.js`).
  - Cron harian pukul `09:00 Asia/Jakarta` (`@nestjs/schedule`) untuk mengirim pengingat santai setiap kelipatan 3 hari dengan deduplikasi `ReminderLog`.
- **Panel Admin Website (System RBAC):**
  - Halaman khusus `/admin` terproteksi `SystemAdminGuard` (`SystemRole.ADMIN`) untuk memantau metrik platform dan kesehatan layanan (PostgreSQL, OCR, SMTP, Web Push), mengelola seluruh pengguna (cari, filter role/status, paginasi, ubah role admin, suspend/aktifkan akun, paksa logout sesi), memantau seluruh grup, serta memicu scan pengingat utang secara manual.

---

## User Stories

1. **US-1: Akun, Verifikasi Email, Lupa Password & Profil**
   Sebagai pengguna, saya dapat mendaftar dengan verifikasi OTP 6-digit email, masuk menggunakan email atau username, mereset password lewat OTP email jika lupa, mengubah nama/username, serta mengunggah avatar dengan sesi aman berbasis `httpOnly` cookie.
2. **US-2: Pertemanan & Privasi**
   Sebagai pengguna, saya dapat mencari pengguna lain berdasarkan username atau email (tanpa melihat email pengguna yang belum berteman), mengirim/menerima/menolak permintaan pertemanan, dan mengelola daftar teman.
3. **US-3: Grup Patungan, Undangan Grup & Event**
   Sebagai admin grup, saya dapat membuat grup patungan, menambahkan teman langsung atau mengirim undangan verifikasi ke non-teman, mempromosikan admin lain, membuat event, serta mencari/menyaring event berdasarkan kata kunci, status (`OPEN`/`SETTLED`), dan rentang tanggal dengan paginasi.
4. **US-4: Split Bill Rata & Per Item (Pajak & Diskon)**
   Sebagai anggota event, saya dapat mencatat pengeluaran bagi rata (`EQUAL`) atau per item (`ITEMIZED`) lengkap dengan pajak, servis, diskon, dan foto struk, serta mencari/menyaring pengeluaran berdasarkan kategori dan pembayar dengan pembagian tepat per rupiah.
5. **US-5: Auto-Scan Struk Belanja (OCR)**
   Sebagai anggota event, saya dapat memotret atau mengunggah foto struk (termasuk memutar orientasi foto) agar daftar item dan harga terisi otomatis ke form review untuk diperiksa dan disesuaikan sebelum disimpan.
6. **US-6: Pelunasan Transfer, Bukti Bayar & Auto-LUNAS**
   Sebagai peminjam, saya dapat melihat rekomendasi transfer minimal dan mengunggah bukti transfer agar penerima dapat memverifikasi bukti dan mengonfirmasi `LUNAS` (dengan konfeti) hingga event otomatis berstatus `SETTLED`.
7. **US-7: Potong Utang Silang Lintas Event (Offset)**
   Sebagai pengguna yang memiliki utang ke teman di Event B sekaligus piutang dari teman yang sama di Event A, saya dapat mengajukan **Bayar dengan Sisa Utang (Offset)** dari `/debts` agar kedua event terpotong secara atomik saat dikonfirmasi lawan transaksi.
8. **US-8: Notifikasi 3 Kanal & Pengingat Santai Otomatis**
   Sebagai pengguna, saya menerima notifikasi in-app, email dengan tautan langsung, dan opsional Web Push untuk aktivitas pertemanan, undangan grup, event baru, pengeluaran, pelunasan, serta pengingat santai otomatis kelipatan 3 hari untuk utang yang belum dibayar.
9. **US-9: Manajemen & Monitoring Admin Website**
   Sebagai Admin Website (`SystemRole.ADMIN`), saya dapat memantau statistik dan kesehatan layanan sistem, mencari/memfilter seluruh pengguna dan grup, mengubah hak admin, menonaktifkan/mengaktifkan akun, mencabut sesi aktif pengguna, dan memicu cron pengingat utang secara manual.

---

## Tech Stack

| Layer | Teknologi |
| --- | --- |
| Monorepo | `pnpm` Workspaces |
| Frontend (`apps/web`) | Next.js 15 (App Router), React 19, TypeScript, Tailwind CSS (Soft Neubrutalism), TanStack React Query, React Hook Form, Zod, Framer Motion, Custom Oyen Pixel-Art SVG Icons, Sonner, Canvas Confetti |
| Backend (`apps/api`) | NestJS 11, TypeScript, Prisma ORM 6, PostgreSQL 16, Passport JWT, bcryptjs, Multer, `@nestjs/schedule`, Nodemailer, `web-push`, Helmet, `@nestjs/throttler`, Swagger (`/docs`) |
| OCR Service (`services/ocr`) | Python 3.10+, FastAPI, Uvicorn, Pillow, Hugging Face Donut (`naver-clova-ix/donut-base-finetuned-cord-v2`) + preprocessing deskew/crop + `OCR_MOCK` |
| Testing | Jest, Supertest (8 E2E suites + unit tests dengan test DB terpisah, coverage ≥ 70%), Python `unittest` |

---

## Ringkasan Arsitektur & Endpoint API

```text
BayarenRek/
├── apps/
│   ├── api/                 # NestJS 11 REST API + Prisma + PostgreSQL
│   │   ├── prisma/          # schema.prisma (15 model), migrations/, seed.ts
│   │   ├── src/             # auth, users, files, friends, groups, events,
│   │   │                    # expenses, settlements, debts, notifications, admin, health, common
│   │   └── test/            # Jest + Supertest E2E suites (DATABASE_URL_TEST)
│   └── web/                 # Next.js 15 App Router + Tailwind CSS
│       ├── public/sw.js     # Service Worker Web Push
│       └── src/app/         # /, /login, /register, /forgot-password, /dashboard,
│                            # /friends, /groups, /groups/[groupId], /events/[eventId],
│                            # /debts, /notifications, /settings, /profile, /admin
└── services/
    └── ocr/                 # Python FastAPI OCR (Donut CORD-v2 + deskew/crop + OCR_MOCK)
```

| Modul | Endpoint Utama |
| --- | --- |
| Auth | `POST /auth/register/request-otp`, `POST /auth/register`, `POST /auth/login`, `POST /auth/forgot-password/request-otp`, `POST /auth/forgot-password/reset`, `POST /auth/refresh`, `POST /auth/logout`, `GET /auth/me` |
| Users & Files | `GET /users/search`, `PATCH /users/me`, `POST /users/me/avatar`, `GET /files/avatars/:id`, `GET /files/receipts/:expenseId`, `GET /files/proofs/:settlementId` |
| Friends | `GET /friends`, `POST /friends/requests`, `PATCH /friends/requests/:id/accept`, `PATCH /friends/requests/:id/reject`, `DELETE /friends/:id` |
| Groups & Invites | `GET /groups`, `POST /groups`, `GET /groups/:groupId`, `PATCH /groups/:groupId`, `DELETE /groups/:groupId`, `POST /groups/:groupId/members`, `PATCH /groups/:groupId/members/:userId/promote`, `DELETE /groups/:groupId/members/:userId`, `GET /groups/invitations`, `PATCH /groups/invitations/:invitationId/accept\|reject`, `DELETE /groups/:groupId/invitations/:invitationId` |
| Events | `GET /groups/:groupId/events`, `POST /groups/:groupId/events`, `GET /events/:eventId`, `PATCH /events/:eventId`, `DELETE /events/:eventId`, `GET /events/:eventId/balances` |
| Expenses & OCR | `GET /events/:eventId/expenses`, `POST /events/:eventId/expenses`, `GET /expenses/:id`, `PATCH /expenses/:id`, `DELETE /expenses/:id`, `POST /expenses/scan-receipt` |
| Settlements & Debts | `GET /debts`, `POST /events/:eventId/settlements`, `POST /settlements/offset`, `PATCH /settlements/:id/confirm\|reject\|cancel` |
| Notifications | `GET /notifications`, `PATCH /notifications/:id/read`, `PATCH /notifications/read-all`, `POST /notifications/push-subscription`, `DELETE /notifications/push-subscription` |
| Admin Website | `GET /admin/overview`, `GET /admin/users`, `PATCH /admin/users/:userId/role`, `PATCH /admin/users/:userId/suspend`, `POST /admin/users/:userId/revoke-sessions`, `GET /admin/groups`, `POST /admin/reminders/trigger` |

Dokumentasi kontrak API interaktif tersedia di Swagger UI (`/docs`) saat `SWAGGER_ENABLED=true`.

---

## Entity Relationship Diagram (ERD)

Skema lengkap di [`apps/api/prisma/schema.prisma`](apps/api/prisma/schema.prisma) terdiri dari **15 model** dengan seluruh nilai nominal disimpan sebagai `Int` (Rupiah bulat):

```mermaid
erDiagram
    User ||--o{ RefreshToken : "owns"
    User ||--o{ PasswordResetCode : "requests_reset"
    User ||--o{ Friendship : "requests"
    User ||--o{ Friendship : "receives"
    User ||--o{ Group : "creates"
    User ||--o{ GroupMember : "joins"
    User ||--o{ GroupInvitation : "invites"
    User ||--o{ GroupInvitation : "invited_to"
    User ||--o{ Event : "creates"
    User ||--o{ Expense : "pays"
    User ||--o{ Expense : "creates"
    User ||--o{ ExpenseShare : "owes"
    User ||--o{ Settlement : "sends"
    User ||--o{ Settlement : "receives"
    User ||--o{ Settlement : "proposes"
    User ||--o{ Notification : "receives"
    User ||--o{ ReminderLog : "debtor"
    User ||--o{ ReminderLog : "creditor"

    Group ||--o{ GroupMember : "has"
    Group ||--o{ GroupInvitation : "sends"
    Group ||--o{ Event : "contains"

    Event ||--o{ Expense : "tracks"
    Event ||--o{ Settlement : "settles"
    Event ||--o{ Settlement : "offset_ref"
    Event ||--o{ ReminderLog : "reminds"

    Expense ||--o{ ExpenseItem : "lists"
    Expense ||--o{ ExpenseShare : "splits_into"

    Settlement |o--o| Settlement : "offset_pair"

    User {
        string id PK
        string name
        string username UK
        string email UK
        string passwordHash
        enum systemRole
        boolean isSuspended
        string avatarPath
        json pushSubscription
        datetime createdAt
    }

    RefreshToken {
        string id PK
        string userId FK
        string tokenHash UK
        string familyId
        datetime expiresAt
        boolean revoked
        datetime createdAt
    }

    EmailVerificationCode {
        string id PK
        string email
        string codeHash
        datetime expiresAt
        int attempts
        datetime consumedAt
        datetime createdAt
    }

    PasswordResetCode {
        string id PK
        string userId FK
        string email
        string codeHash
        datetime expiresAt
        int attempts
        datetime consumedAt
        datetime createdAt
    }

    Friendship {
        string id PK
        string requesterId FK
        string addresseeId FK
        enum status
        datetime createdAt
    }

    Group {
        string id PK
        string name
        string description
        string createdById FK
        datetime createdAt
    }

    GroupMember {
        string id PK
        string groupId FK
        string userId FK
        enum role
        datetime joinedAt
    }

    GroupInvitation {
        string id PK
        string groupId FK
        string inviterId FK
        string inviteeId FK
        enum status
        datetime createdAt
        datetime respondedAt
    }

    Event {
        string id PK
        string groupId FK
        string title
        string description
        datetime eventDate
        enum status
        string createdById FK
        datetime createdAt
    }

    Expense {
        string id PK
        string eventId FK
        string paidById FK
        string createdById FK
        string title
        enum category
        enum splitType
        int subtotalAmount
        int taxAndServiceAmount
        int discountAmount
        int totalAmount
        string receiptPath
        datetime createdAt
    }

    ExpenseItem {
        string id PK
        string expenseId FK
        string name
        int quantity
        int price
        string[] assignedUserIds
    }

    ExpenseShare {
        string id PK
        string expenseId FK
        string userId FK
        int amountOwed
    }

    Settlement {
        string id PK
        string eventId FK
        string fromUserId FK
        string toUserId FK
        int amount
        enum method
        enum status
        string proofPath
        string offsetRefEventId FK
        string offsetPairId FK
        string note
        string createdById FK
        datetime lastRemindedAt
        datetime createdAt
        datetime confirmedAt
    }

    Notification {
        string id PK
        string userId FK
        enum type
        string title
        string message
        string linkUrl
        boolean isRead
        datetime createdAt
    }

    ReminderLog {
        string id PK
        string eventId FK
        string fromUserId FK
        string toUserId FK
        datetime lastRemindedAt
    }
```

---

## Setup Lokal

### Prasyarat
- Node.js 20+ dan `pnpm`
- PostgreSQL 16 (bisa via **Docker Desktop** atau **PostgreSQL 16 lokal**)
- Mailpit (via Docker) atau SMTP aktif untuk verifikasi OTP email & notifikasi email
- Python 3.10+ (opsional jika ingin menjalankan `services/ocr` secara langsung)

### 1. Install Dependencies
```bash
pnpm install
```

### 2. Jalankan Database & Mailpit

**Opsi A: Docker Compose (PostgreSQL dev, PostgreSQL test, Mailpit):**
```bash
pnpm db:up
```
- Dev DB: `localhost:5432/bayarenrek_dev`
- Test DB: `localhost:5433/bayarenrek_test`
- Mailpit UI: `http://localhost:8025` (SMTP port `1025`)

**Opsi B: Tanpa Docker (PostgreSQL 16 Lokal):**
Buat user dan dua database (`bayarenrek_dev` dan `bayarenrek_test`) via `psql` atau pgAdmin:
```sql
CREATE USER bayarenrek WITH PASSWORD 'bayarenrek_dev_password' CREATEDB;
CREATE DATABASE bayarenrek_dev OWNER bayarenrek;
CREATE DATABASE bayarenrek_test OWNER bayarenrek;
```
Lalu arahkan `DATABASE_URL` ke `localhost:5432/bayarenrek_dev` dan `DATABASE_URL_TEST` ke `localhost:5432/bayarenrek_test` di `apps/api/.env`.

### 3. Konfigurasi Environment Variables
Salin file `.env.example` masing-masing ke:
- `apps/api/.env`
- `apps/web/.env.local`
- `services/ocr/.env`

Generate VAPID key lokal untuk Web Push (opsional):
```bash
pnpm --filter bayarenrek-api exec web-push generate-vapid-keys
```

### 4. Migrasi & Seed Database
```bash
pnpm db:migrate
pnpm db:seed
```
Untuk menyinkronkan skema test DB sebelum E2E test:
```powershell
# PowerShell
$env:DATABASE_URL="<DATABASE_URL_TEST>"; pnpm --filter bayarenrek-api exec prisma migrate deploy
```

### 5. Menjalankan Aplikasi Lokal
Buka 2 terminal (dan terminal ke-3 opsional untuk OCR):
```bash
# Terminal 1: Backend API (http://localhost:4000, Swagger di http://localhost:4000/docs)
pnpm dev:api

# Terminal 2: Frontend Web (http://localhost:3000)
pnpm dev:web

# Terminal 3 (Opsional): Python FastAPI OCR Service (http://localhost:8000)
cd services/ocr
pip install -r requirements.txt
uvicorn app.main:app --host 0.0.0.0 --port 8000 --workers 1
```

### 6. Menjalankan Pengujian & Build
```bash
# Unit + E2E tests + coverage check (>= 70% untuk stmts, branches, funcs, lines)
pnpm test:cov

# Build seluruh workspace (apps/api & apps/web)
pnpm build

# Unit test parser & preprocessing OCR Python
cd services/ocr && python -m unittest discover -s tests -v
```

---

## Akun Demo (Hasil Seed)

Semua akun demo dari `pnpm db:seed` memakai password: **`Password123!`**

| Nama | Username | Email | Role Sistem | Peran di Grup "Anak Kos" | Kondisi Saldo Awal |
| --- | --- | --- | --- | --- | --- |
| Admin BayarenRek! | `admin` | `admin@demo.com` | `ADMIN` | - | Akses penuh panel Admin Website (`/admin`) |
| Andi Pratama | `andi` | `andi@demo.com` | `USER` | `ADMIN` | Utang Rp15.000 ke Abdul di Event A; Piutang Rp13.000 dari Abdul & Rp13.000 dari Budi di Event B |
| Abdul Hakim | `abdul` | `abdul@demo.com` | `USER` | `MEMBER` | Piutang Rp15.000 dari Andi di Event A; Utang Rp13.000 ke Andi di Event B *(siap demo OFFSET maks Rp13.000)* |
| Budi Santoso | `budi` | `budi@demo.com` | `USER` | `MEMBER` | Utang Rp13.000 ke Andi di Event B |

---

## Daftar Environment Variables

Lihat [`.env.example`](.env.example) dan [`.env.prod.example`](.env.prod.example) untuk nilai contoh lengkap:

| Variabel | Lokasi | Keterangan |
| --- | --- | --- |
| `DATABASE_URL` | `apps/api` | Koneksi PostgreSQL development/produksi |
| `DATABASE_URL_TEST` | `apps/api` | Koneksi PostgreSQL khusus E2E test |
| `JWT_ACCESS_SECRET`, `JWT_REFRESH_SECRET` | `apps/api` | Secret penandatanganan JWT access (15m) & refresh (7d) |
| `COOKIE_DOMAIN`, `COOKIE_SECURE`, `COOKIE_SAMESITE`, `COOKIE_REFRESH_PATH` | `apps/api` | Konfigurasi `httpOnly` cookie (lokal: kosong, `false`, `lax`, `/auth`) |
| `WEB_ORIGIN` | `apps/api` | Origin frontend yang diizinkan CORS & `OriginGuard` |
| `SWAGGER_ENABLED` | `apps/api` | `true` di lokal untuk aktifkan `/docs` (`false` di produksi) |
| `SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`, `SMTP_PASS`, `SMTP_FROM` | `apps/api` | Konfigurasi SMTP (Mailpit lokal: `localhost:1025`) |
| `VAPID_PUBLIC_KEY`, `VAPID_PRIVATE_KEY`, `VAPID_SUBJECT` | `apps/api` | Kunci Web Push VAPID |
| `OCR_SERVICE_URL`, `OCR_MOCK` | `apps/api`, `services/ocr` | URL FastAPI OCR & flag mock (`true` di lokal) |
| `NEXT_PUBLIC_API_URL`, `NEXT_PUBLIC_VAPID_PUBLIC_KEY`, `API_PROXY_TARGET` | `apps/web` | URL API backend, public VAPID key browser, dan target rewrite proxy opsional (`/api/*`) |

---

## Deployment (Vercel + Azure VM + Caddy)

Topologi produksi menggunakan **satu domain utama** (`<domain>`) atau mode proxy same-origin (`/api/*`) agar cookie `httpOnly` (`SameSite=Lax`, `COOKIE_SECURE=true`), CORS, dan Web Push (wajib HTTPS) bekerja konsisten di semua browser:

- **Frontend (`apps/web`)** -> **Vercel** di `https://app.<domain>`
- **Backend (`apps/api`) + PostgreSQL + `services/ocr` + Caddy** -> **1 Azure Linux VM (`Standard_B2s`, 2 vCPU, 4 GB RAM, Ubuntu 22.04/24.04)** via [`docker-compose.prod.yml`](docker-compose.prod.yml) di `https://api.<domain>`

### 1. Siapkan Azure VM, NSG & 2 GB Swap
- Buat VM Ubuntu (`Standard_B2s`, 2 vCPU, 4 GB RAM) di Azure Portal.
- Atur **Network Security Group (NSG) Inbound Rules**:
  - Port **`22` (SSH):** khusus dari IP sendiri (*Source: My IP*).
  - Port **`80` (HTTP)** & **`443` (HTTPS):** dari `Any` (untuk Caddy & Let's Encrypt).
  - *(PostgreSQL `5432`, API `4000`, dan OCR `8000` hanya di-`expose` internal Docker dan tidak dibuka ke publik.)*
- Tambahkan **2 GB swap** di VM dan install Docker Engine + Docker Compose plugin:
  ```bash
  sudo fallocate -l 2G /swapfile
  sudo chmod 600 /swapfile
  sudo mkswap /swapfile
  sudo swapon /swapfile
  echo '/swapfile none swap sw 0 0' | sudo tee -a /etc/fstab

  curl -fsSL https://get.docker.com | sudo sh
  sudo usermod -aG docker $USER
  ```

### 2. Konfigurasi DNS Records
- **`A` record:** Host `api` -> Public IP Azure VM.
- **`CNAME` record:** Host `app` -> target CNAME dari Vercel (misal `cname.vercel-dns.com`).

### 3. Deploy Backend + PostgreSQL + OCR + Caddy di Azure VM
```bash
git clone <URL_REPO_GITHUB_KAMU> bayarenrek
cd bayarenrek

mkdir -p uploads/receipts uploads/proofs uploads/avatars
cp .env.prod.example .env.prod
nano .env.prod

docker compose -f docker-compose.prod.yml --env-file .env.prod up -d --build
```
- Entrypoint container `api` otomatis menjalankan `npx prisma migrate deploy`.
- Jika RAM 4 GB terasa berat saat inferensi Donut OCR, set `OCR_MOCK="true"` dan `PRELOAD_OCR_MODEL="false"` di `.env.prod` sebagai fallback.
- Jalankan seed demo manual bila diperlukan:
  ```bash
  docker compose -f docker-compose.prod.yml exec api node dist/prisma/seed.js
  ```

### 4. Deploy Frontend (`apps/web`) ke Vercel
1. Import repository GitHub ke Vercel -> atur **Root Directory** ke `apps/web`.
2. Tambahkan Environment Variables di Vercel Project Settings sebelum build:
   - `NEXT_PUBLIC_API_URL` = `https://api.<domain>` *(atau `/api` jika memakai `API_PROXY_TARGET`)*
   - `NEXT_PUBLIC_VAPID_PUBLIC_KEY` = nilai yang sama dengan `VAPID_PUBLIC_KEY` di `.env.prod`
3. Deploy dan pasangkan custom domain **`app.<domain>`** di **Settings -> Domains**.

### 5. Backup Database (`pg_dump`)
```bash
docker compose -f docker-compose.prod.yml --env-file .env.prod exec -T postgres \
  pg_dump -U bayarenrek bayarenrek_prod > "backup_$(date +%F).sql"
```
