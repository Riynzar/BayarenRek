# BayarenRek!

> **"Tak Talangi Sek, Tapi Bayaren Rek!"**

**BayarenRek!** adalah aplikasi web *Split Bill & Group Expense Manager* full-stack untuk mencatat patungan nongkrong, anak kos, maupun liburan bareng teman secara transparan — lengkap dengan pembagian rata & per item (termasuk pajak, servis, dan diskon pas per rupiah), scan struk otomatis berbasis OCR, penyederhanaan utang otomatis, potong utang silang lintas event (**Offset**), serta notifikasi 3 kanal (in-app, email, dan Web Push).

---

## Fitur Utama

- **Autentikasi Aman Berbasis Cookie (`httpOnly`):** Register, login, refresh token dengan *rotation* & deteksi *token reuse* (otomatis mencabut satu keluarga sesi), proteksi CSRF (`OriginGuard` + `SameSite=Lax`), dan `helmet`.
- **Pertemanan & Grup Patungan (RBAC):** Cari pengguna dengan filter privasi, permintaan pertemanan dengan *auto-accept* untuk request timbal-balik, manajemen grup (`ADMIN` / `MEMBER`), serta proteksi agar anggota dengan saldo belum lunas tidak bisa keluar/dihapus.
- **Event & Pengeluaran (`EQUAL` & `ITEMIZED`):** Banyak pembayar dalam satu event, perhitungan ulang di backend agar `sum(shares) === totalAmount` selalu tepat per rupiah, pembagian pajak/servis & diskon proporsional dengan *largest remainder method*, upload foto struk terproteksi, dan kunci edit/hapus saat sudah ada pelunasan.
- **Scan Struk Otomatis (OCR):** Microservice Python FastAPI menggunakan `naver-clova-ix/donut-base-finetuned-cord-v2` (dengan mode lokal deterministik `OCR_MOCK=true`) untuk *auto-fill* form review item yang tetap bisa diedit pengguna.
- **Saldo, Penyederhanaan Utang & Offset Silang:** Rumus saldo bersih `net = totalPaid - totalOwed + settledOut - settledIn`, rekomendasi transfer minimal (*greedy matching*), halaman **Utang Saya** (`/debts`) lintas grup, pelunasan `TRANSFER` dengan bukti gambar, **Offset** ("Bayar dengan Sisa Utang") atomik lintas 2 event, dan transisi otomatis status event ke `SETTLED` (`LUNAS`) + selebrasi konfeti.
- **Notifikasi 3 Kanal & Pengingat Cron:** Notifikasi in-app (dropdown lonceng & `/notifications`), email via Nodemailer, Web Push via VAPID + Service Worker, serta cron harian pukul `09:00 Asia/Jakarta` untuk pengingat santai kelipatan 3 hari dengan deduplikasi `ReminderLog`.

---

## User Stories

1. **US-1 — Akun, Profil & Keamanan Sesi:** Sebagai pengguna baru, saya dapat mendaftar, masuk, mengganti nama/username, dan mengunggah foto profil (avatar) dengan sesi aman berbasis `httpOnly` cookie agar akun saya terlindungi.
2. **US-2 — Pertemanan & Privasi:** Sebagai pengguna, saya dapat mencari teman berdasarkan username atau email (tanpa melihat email pengguna yang belum berteman), mengirim/menerima/menolak permintaan pertemanan, dan mengelola daftar teman.
3. **US-3 — Grup Patungan & Event:** Sebagai admin grup, saya dapat membuat grup patungan, menambahkan anggota dari daftar teman atau lewat username/email persis, membuat event, serta mencari/menyaring event berdasarkan status dan rentang tanggal.
4. **US-4 — Split Bill Rata & Per Item (Pajak & Diskon):** Sebagai anggota event, saya dapat mencatat pengeluaran bagi rata (`EQUAL`) atau per item (`ITEMIZED`) lengkap dengan pajak, servis, diskon, dan foto struk sehingga total tagihan terbagi pas per rupiah.
5. **US-5 — Auto-Scan Struk Belanja (OCR):** Sebagai anggota event, saya dapat memotret atau mengunggah struk belanja agar daftar item dan harga terisi otomatis ke form review yang bisa saya koreksi sebelum disimpan.
6. **US-6 — Pelunasan Transfer & Auto-LUNAS:** Sebagai peminjam, saya dapat melihat rekomendasi transfer minimal dan mengirim bukti transfer agar penerima dapat mengonfirmasi `LUNAS` (dengan animasi konfeti) hingga event otomatis berubah menjadi `SETTLED`.
7. **US-7 — Potong Utang Silang Lintas Event (Offset):** Sebagai pengguna yang berutang ke teman di Event B tetapi ditalangi teman yang sama di Event A, saya dapat mengajukan **Bayar dengan Sisa Utang (Offset)** dari halaman **Utang Saya** agar kedua event terpotong secara atomik setelah dikonfirmasi.
8. **US-8 — Notifikasi & Pengingat Santai:** Sebagai pengguna, saya mendapatkan notifikasi in-app, email, dan opsional Web Push ketika ada pengeluaran baru, pengajuan pelunasan, konfirmasi `LUNAS`, serta pengingat santai otomatis setiap kelipatan 3 hari untuk utang yang belum dibayar.

---

## Tech Stack

| Layer | Teknologi |
| --- | --- |
| Monorepo | `pnpm` Workspaces |
| Frontend (`apps/web`) | Next.js 15 (App Router), TypeScript, Tailwind CSS (Soft Neubrutalism), React Query, React Hook Form, Zod, Framer Motion, Lucide Icons, Sonner, Canvas Confetti |
| Backend (`apps/api`) | NestJS 11, TypeScript, Prisma ORM, PostgreSQL 16, Passport JWT, Multer, `@nestjs/schedule`, Nodemailer, `web-push`, Helmet, `@nestjs/throttler`, Swagger (`/docs`) |
| OCR Service (`services/ocr`) | Python 3.10+, FastAPI, Uvicorn, Pillow, Hugging Face Donut (`naver-clova-ix/donut-base-finetuned-cord-v2`) + `OCR_MOCK` |
| Testing | Jest, Supertest (E2E dengan test DB terpisah), Python `unittest` |

---

## Entity Relationship Diagram (ERD)

```mermaid
erDiagram
    User ||--o{ RefreshToken : "owns"
    User ||--o{ Friendship : "requests"
    User ||--o{ Friendship : "receives"
    User ||--o{ Group : "creates"
    User ||--o{ GroupMember : "joins"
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
    }

    Friendship {
        string id PK
        string requesterId FK
        string addresseeId FK
        enum status
    }

    Group {
        string id PK
        string name
        string description
        string createdById FK
    }

    GroupMember {
        string id PK
        string groupId FK
        string userId FK
        enum role
    }

    Event {
        string id PK
        string groupId FK
        string title
        datetime eventDate
        enum status
        string createdById FK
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
        string createdById FK
    }

    Notification {
        string id PK
        string userId FK
        enum type
        string title
        string message
        string linkUrl
        boolean isRead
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
- PostgreSQL 16 (bisa via **Docker Desktop** ATAU **PostgreSQL 16 lokal**)
- Python 3.10+ (opsional jika ingin menjalankan `services/ocr` secara langsung)

### 1. Install Dependencies
```bash
pnpm install
```

### 2. Jalankan Database

**Opsi A — Docker Compose (PostgreSQL dev, PostgreSQL test, Mailpit):**
```bash
pnpm db:up
```
- Dev DB: `localhost:5432/bayarenrek_dev`
- Test DB: `localhost:5433/bayarenrek_test`
- Mailpit UI: `http://localhost:8025` (SMTP port `1025`)

**Opsi B — Tanpa Docker (PostgreSQL 16 Lokal):**
Buat user dan dua database (`bayarenrek_dev` dan `bayarenrek_test`) via `psql` atau pgAdmin:
```sql
CREATE USER bayarenrek WITH PASSWORD 'bayarenrek_dev_password' CREATEDB;
CREATE DATABASE bayarenrek_dev OWNER bayarenrek;
CREATE DATABASE bayarenrek_test OWNER bayarenrek;
```
Lalu arahkan `DATABASE_URL` ke `localhost:5432/bayarenrek_dev` dan `DATABASE_URL_TEST` ke `localhost:5432/bayarenrek_test` di `apps/api/.env`.

### 3. Konfigurasi Environment Variables
Salin `.env.example` ke:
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
```bash
# PowerShell
$env:DATABASE_URL="<DATABASE_URL_TEST>"; pnpm --filter bayarenrek-api exec prisma migrate deploy
```

### 5. Menjalankan Aplikasi Lokal
Buka 2 terminal (dan terminal ke-3 opsional untuk OCR):
```bash
# Terminal 1 — Backend API (http://localhost:4000, Swagger di http://localhost:4000/docs)
pnpm dev:api

# Terminal 2 — Frontend Web (http://localhost:3000)
pnpm dev:web

# Terminal 3 (Opsional) — Python FastAPI OCR Service (http://localhost:8000)
cd services/ocr
pip install -r requirements.txt
uvicorn app.main:app --host 0.0.0.0 --port 8000 --workers 1
```

### 6. Menjalankan Pengujian & Build
```bash
# Unit + E2E tests + coverage check (>= 70%)
pnpm test:cov

# Build seluruh workspace (apps/api & apps/web)
pnpm build

# Unit test parser OCR Python
cd services/ocr && python -m unittest discover -s tests -v
```

---

## Akun Demo (Hasil Seed)

Semua akun demo memakai password: **`Password123!`**

| Nama | Username | Email | Peran di Grup "Anak Kos" | Kondisi Saldo Awal |
| --- | --- | --- | --- | --- |
| Andi Pratama | `andi` | `andi@demo.com` | `ADMIN` | Utang Rp15.000 ke Abdul di Event A; Piutang Rp13.000 dari Abdul & Rp13.000 dari Budi di Event B |
| Abdul Hakim | `abdul` | `abdul@demo.com` | `MEMBER` | Piutang Rp15.000 dari Andi di Event A; Utang Rp13.000 ke Andi di Event B *(siap demo OFFSET maks Rp13.000!)* |
| Budi Santoso | `budi` | `budi@demo.com` | `MEMBER` | Utang Rp13.000 ke Andi di Event B |

---

## Daftar Environment Variables

Lihat [`.env.example`](.env.example) untuk nilai contoh lengkap:

| Variabel | Lokasi | Keterangan |
| --- | --- | --- |
| `DATABASE_URL` | `apps/api` | Koneksi PostgreSQL development |
| `DATABASE_URL_TEST` | `apps/api` | Koneksi PostgreSQL khusus E2E test |
| `JWT_ACCESS_SECRET`, `JWT_REFRESH_SECRET` | `apps/api` | Secret penandatanganan JWT access (15m) & refresh (7d) |
| `COOKIE_DOMAIN`, `COOKIE_SECURE`, `COOKIE_SAMESITE` | `apps/api` | Konfigurasi `httpOnly` cookie (lokal: kosong, `false`, `lax`) |
| `WEB_ORIGIN` | `apps/api` | Origin frontend yang diizinkan CORS & `OriginGuard` |
| `SWAGGER_ENABLED` | `apps/api` | `true` di lokal untuk aktifkan `/docs` |
| `SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`, `SMTP_PASS`, `SMTP_FROM` | `apps/api` | Konfigurasi SMTP (Mailpit lokal: `localhost:1025`) |
| `VAPID_PUBLIC_KEY`, `VAPID_PRIVATE_KEY`, `VAPID_SUBJECT` | `apps/api` | Kunci Web Push VAPID |
| `OCR_SERVICE_URL`, `OCR_MOCK` | `apps/api`, `services/ocr` | URL FastAPI OCR & flag mock (`true` di lokal) |
| `NEXT_PUBLIC_API_URL`, `NEXT_PUBLIC_VAPID_PUBLIC_KEY` | `apps/web` | URL API backend & public VAPID key untuk browser |

---

## Deployment (Vercel + Azure VM + Caddy)

Topologi produksi menggunakan **satu domain utama** (`<domain>`) agar cookie `httpOnly` (`SameSite=Lax`, `COOKIE_DOMAIN=.<domain>`, `COOKIE_SECURE=true`), CORS, dan Web Push (wajib HTTPS) bekerja mulus di semua browser termasuk Safari/iOS:

- **Frontend (`apps/web`)** -> **Vercel** di `https://app.<domain>`
- **Backend (`apps/api`) + PostgreSQL + `services/ocr` + Caddy** -> **1 Azure for Students Linux VM (`Standard_B2s`, 2 vCPU, 4 GB RAM, Ubuntu 22.04/24.04)** via `docker-compose.prod.yml` di `https://api.<domain>`

### 1. Siapkan Azure VM, NSG & 2 GB Swap
- Buat VM Ubuntu (`Standard_B2s`, 2 vCPU, 4 GB RAM) di Azure Portal.
- Atur **Network Security Group (NSG) Inbound Rules**:
  - Port **`22` (SSH):** izinkan **khusus dari IP kamu sendiri** (*Source: My IP*).
  - Port **`80` (HTTP):** izinkan dari `Any` (untuk redirect & ACME Let's Encrypt Caddy).
  - Port **`443` (HTTPS):** izinkan dari `Any`.
  - *(PostgreSQL `5432`, API `4000`, dan OCR `8000` hanya di-`expose` internal Docker dan tidak pernah dibuka ke publik.)*
- Login SSH ke VM, tambahkan **2 GB swap** (penting untuk menjaga stabilitas RAM saat Donut OCR berjalan), dan install Docker Engine + Docker Compose plugin:
  ```bash
  sudo fallocate -l 2G /swapfile
  sudo chmod 600 /swapfile
  sudo mkswap /swapfile
  sudo swapon /swapfile
  echo '/swapfile none swap sw 0 0' | sudo tee -a /etc/fstab

  # Install Docker Engine + Compose plugin (Ubuntu)
  curl -fsSL https://get.docker.com | sudo sh
  sudo usermod -aG docker $USER
  # Logout & login SSH kembali agar grup docker aktif
  ```

### 2. Konfigurasi DNS Records
Di panel DNS domain kamu (`<domain>`):
- **`A` record:** Host `api` -> arahkan ke **Public IP Azure VM**.
- **`CNAME` record:** Host `app` -> arahkan ke target CNAME yang diberikan Vercel (misal `cname.vercel-dns.com`).

### 3. Deploy Backend + PostgreSQL + OCR + Caddy di Azure VM
```bash
git clone <URL_REPO_GITHUB_KAMU> bayarenrek
cd bayarenrek

# Siapkan folder upload milik UID 1000 agar file bertahan saat redeploy
mkdir -p uploads/receipts uploads/proofs uploads/avatars

# Salin template env produksi dan isi semua secret asli
cp .env.prod.example .env.prod
nano .env.prod

# Build & jalankan seluruh stack produksi
docker compose -f docker-compose.prod.yml --env-file .env.prod up -d --build
```
- Entrypoint container `api` otomatis menjalankan `npx prisma migrate deploy` (bukan `migrate dev`).
- **Catatan RAM OCR:** Jika build/inferensi Donut terasa berat di VM 4 GB RAM, set `OCR_MOCK="true"` dan `PRELOAD_OCR_MODEL="false"` di `.env.prod` lalu jalankan `docker compose -f docker-compose.prod.yml --env-file .env.prod up -d --build` sebagai fallback aman.
- **Seed Demo (Manual Saja):**
  ```bash
  docker compose -f docker-compose.prod.yml exec api node dist/prisma/seed.js
  ```

### 4. Deploy Frontend (`apps/web`) ke Vercel
1. Import repository GitHub ke Vercel -> atur **Root Directory** ke `apps/web`.
2. **Wajib sebelum build pertama:** tambahkan Environment Variables di Vercel Project Settings *(karena `NEXT_PUBLIC_*` di-bake saat build)*:
   - `NEXT_PUBLIC_API_URL` = `https://api.<domain>`
   - `NEXT_PUBLIC_VAPID_PUBLIC_KEY` = *(nilai yang sama dengan `VAPID_PUBLIC_KEY` di `.env.prod` Azure VM)*
3. Klik **Deploy**, lalu tambahkan custom domain **`app.<domain>`** di menu **Settings -> Domains**.

### 5. Checklist Environment Variables Produksi (`.env.prod`)
- `API_DOMAIN=api.<domain>`, `WEB_ORIGIN=https://app.<domain>`
- `COOKIE_DOMAIN=.<domain>`, `COOKIE_SECURE=true`, `COOKIE_SAMESITE=lax`
- `SWAGGER_ENABLED=false`
- `POSTGRES_PASSWORD`, `DATABASE_URL` (host `postgres:5432`)
- `JWT_ACCESS_SECRET`, `JWT_REFRESH_SECRET` (acak min 32 karakter)
- `SMTP_HOST`, `SMTP_PORT` (`587` atau `465`, jangan `25`), `SMTP_USER`, `SMTP_PASS`, `SMTP_FROM`
- `VAPID_PUBLIC_KEY`, `VAPID_PRIVATE_KEY`, `VAPID_SUBJECT`
- `OCR_MOCK=false` *(atau `true` sebagai fallback)*, `OCR_SERVICE_URL=http://ocr:8000`

### 6. Backup Database (`pg_dump`)
Jalankan secara berkala di Azure VM untuk menyimpan salinan SQL database produksi:
```bash
docker compose -f docker-compose.prod.yml --env-file .env.prod exec -T postgres \
  pg_dump -U bayarenrek bayarenrek_prod > "backup_$(date +%F).sql"
```
