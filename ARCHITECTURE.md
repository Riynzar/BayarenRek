# Arsitektur Teknis — BayarenRek!

Dokumen ini merangkum struktur modul, algoritma inti keuangan, mekanisme transaksi atomik, arsitektur keamanan, dan keputusan desain atas detail yang bersifat terbuka pada spesifikasi.

---

## 1. Gambaran Monorepo & Modul

```text
BayarenRek/
├── apps/
│   ├── api/                 # NestJS 11 REST API + Prisma + PostgreSQL
│   │   ├── prisma/          # schema.prisma, migrations/, seed.ts
│   │   ├── src/
│   │   │   ├── auth/        # JWT strategy, refresh rotation & reuse detection
│   │   │   ├── users/       # Search (privacy-filtered), profile, avatar upload
│   │   │   ├── files/       # Protected file streaming (avatars, receipts, proofs)
│   │   │   ├── friends/     # Friend requests, mutual auto-accept, unordered pair lock
│   │   │   ├── groups/      # Groups CRUD, RBAC (ADMIN/MEMBER), balance leave-lock
│   │   │   ├── events/      # Events CRUD + EventBalanceService (auto-SETTLED)
│   │   │   ├── expenses/    # EQUAL/ITEMIZED CRUD, edit lock, ReceiptScannerService
│   │   │   ├── settlements/ # TRANSFER & atomic paired OFFSET workflow
│   │   │   ├── debts/       # Cross-group /debts per-person aggregator
│   │   │   ├── notifications/# In-app, MailService, WebPushService, ReminderCronService
│   │   │   └── common/      # Guards, filter, upload magic-bytes, pure finance utils
│   │   └── test/            # Jest + Supertest E2E suites (DATABASE_URL_TEST)
│   └── web/                 # Next.js 15 App Router + Tailwind (Soft Neubrutalism)
│       ├── public/sw.js     # Service worker Web Push
│       └── src/
│           ├── app/         # /, /login, /register, /dashboard, /friends, /groups,
│           │                # /groups/[groupId], /events/[eventId], /debts,
│           │                # /notifications, /settings
│           ├── components/  # AppShell, NotificationBell, ExpenseForm, ReceiptScannerPanel
│           ├── hooks/       # useAuth
│           └── lib/         # apiFetch (single-flight refresh), format, confetti
└── services/
    └── ocr/                 # Python FastAPI OCR (Donut CORD-v2 + OCR_MOCK)
```

---

## 2. Algoritma Pembagian Uang (`src/common/finance/money-split.util.ts`)

Seluruh nilai mata uang disimpan dan dihitung sebagai bilangan bulat Rupiah (`Int`). Fungsi murni `computeExpenseSplit` menjamin invarian ketat:

$$\sum \text{ExpenseShare.amountOwed} = \text{totalAmount}$$

1. **Validasi ketat:** Semua input moneter wajib bilangan bulat non-negatif; menolak (`400`) apabila `discountAmount > subtotalAmount + taxAndServiceAmount`.
2. **Mode `EQUAL`:**
   - `totalAmount = subtotalAmount + taxAndServiceAmount - discountAmount`
   - Pembagian dasar: `base = Math.floor(totalAmount / n)`
   - Sisa pembulatan (`0 .. n-1` rupiah) diberikan kepada `paidById` jika ikut serta dalam `participantIds`, atau ke peserta pertama jika pembayar tidak ikut patungan.
3. **Mode `ITEMIZED`:**
   - Setiap item memiliki `quantity >= 1`, `price >= 0`, dan minimal 1 assignee (`assignedUserIds`).
   - Biaya baris (`quantity * price`) dibagi rata ke assignee item tersebut; sisa pembulatan item masuk ke assignee pertama.
   - Subtotal item tiap peserta dijumlahkan, lalu `taxAndServiceAmount` dan `discountAmount` didistribusikan secara proporsional menggunakan **Largest Remainder Method** berbasis aritmetika integer murni:
     - `floorShare = Math.floor((weight_u * total) / sumWeights)`
     - `exactRemainder = (weight_u * total) % sumWeights`
     - Menggunakan operasi modulo integer menghilangkan risiko drift *floating-point* IEEE-754 saat mengurutkan sisa terbesar.
   - Selisih akhir (jika terjadi *clamping* non-negatif) diserap oleh `paidById` (atau peserta pertama).

---

## 3. Rumus Saldo Bersih & Penyederhanaan Utang (`src/common/finance/balance.util.ts`)

Hanya settlement berstatus `CONFIRMED` yang memengaruhi saldo bersih per anggota dalam satu event:

$$\text{net} = \text{totalPaid} - \text{totalOwed} + \text{settledOut} - \text{settledIn}$$

- **totalPaid:** total pengeluaran yang ditalangi user pada event tersebut.
- **totalOwed:** total porsi (`ExpenseShare.amountOwed`) yang menjadi beban user.
- **settledOut:** total pelunasan `CONFIRMED` di mana user adalah `fromUserId` (membayar keluar -> mengurangi utang).
- **settledIn:** total pelunasan `CONFIRMED` di mana user adalah `toUserId` (menerima masuk -> mengurangi piutang).

**Penyederhanaan Transfer Minimal:**
- Daftar kreditur (`net > 0`) dan debitur (`net < 0`) diurutkan menurun berdasarkan nominal absolut.
- Secara *greedy*, debitur terbesar dipasangkan dengan kreditur terbesar sebesar `min(debtor, creditor)` hingga seluruh saldo selesai dipasangkan.

**Auto-`SETTLED`:**
- Fungsi `EventBalanceService.reEvaluateEventStatus` dipanggil di dalam transaksi setiap kali ada perubahan pengeluaran atau konfirmasi pelunasan.
- Event berubah menjadi `SETTLED` **hanya jika** memiliki minimal 1 pengeluaran **DAN** semua anggota memiliki `net === 0`.
- Menambahkan pengeluaran baru pada event `SETTLED` otomatis membukanya kembali ke `OPEN`.

---

## 4. Transaksi Atomik OFFSET & Reservasi Pending (`src/settlements/`, `src/common/finance/settlement-limit.util.ts`)

1. **Batas Pelunasan & Reservasi Pending:**
   Untuk pasangan `(fromUserId, toUserId)` dalam sebuah event:
   $$\text{maxPayable} = \min\big(\max(0, -\text{net}_{\text{from}} - \text{pendingOut}_{\text{from}}),\; \max(0, \text{net}_{\text{to}} - \text{pendingIn}_{\text{to}})\big)$$
   Perhitungan ini mencegah pengajuan transfer atau offset ganda yang melebihi utang/piutang sebenarnya saat settlement sebelumnya masih `PENDING_CONFIRMATION`.
2. **Pengajuan `POST /settlements/offset`:**
   - Memvalidasi `sourceEventId !== targetEventId`, kedua pihak anggota kedua grup, serta `amount <= sourceMaxPayable` dan `amount <= targetMaxPayable`.
   - Di dalam **satu `prisma.$transaction`**, sistem membuat 2 record `Settlement` berstatus `PENDING_CONFIRMATION` dengan `method: OFFSET`:
     - **Record A** (`sourceEventId`): `caller -> counterparty`, `offsetRefEventId = targetEventId`
     - **Record B** (`targetEventId`): `counterparty -> caller`, `offsetRefEventId = sourceEventId`, `offsetPairId = A.id`
     - **Update Record A:** `offsetPairId = B.id` (tautan simetris 1-ke-1).
3. **Konfirmasi / Penolakan:**
   - Hanya pihak lawan transaksi (`callerId !== createdById`) yang boleh memanggil `PATCH /settlements/:id/confirm` atau `/reject` menggunakan ID Record A **maupun** Record B.
   - Dalam satu transaksi atomik, kedua record berubah status bersamaan (`CONFIRMED` atau `REJECTED`) dan kedua event dievaluasi ulang status `SETTLED`-nya.

---

## 5. Keamanan & Local-First Parity

- **Cookies & CSRF:** `access_token` (15 menit, `Path=/`) dan `refresh_token` (7 hari, `Path=/auth`) disimpan di `httpOnly` cookie dengan `SameSite=Lax`. `OriginGuard` menolak setiap mutasi (non-GET/HEAD/OPTIONS) yang membawa header `Origin` berbeda dari `WEB_ORIGIN`.
- **Single-Flight Refresh di Frontend (`apps/web/src/lib/api.ts`):** Jika beberapa request React Query menerima `401` secara bersamaan, semuanya berbagi satu promise `POST /auth/refresh` sehingga tidak memicu *false-positive* deteksi reuse refresh token.
- **Upload & Streaming Aman:** Multer menyimpan file dengan nama UUID acak, batas 2MB (`413`), filter MIME/ekstensi (`400`), dan verifikasi **magic bytes** JPEG/PNG/WEBP (langsung menghapus file jika dipalsukan). File hanya disajikan melalui endpoint `GET /files/*` dengan `JwtAuthGuard` + verifikasi keanggotaan grup dan Helmet `crossOriginResourcePolicy: 'same-site'`.

---

## 6. Keputusan atas Detail Ambigu

| Area | Keputusan yang Diambil | Alasan |
| --- | --- | --- |
| Hashing Password | `bcryptjs` (cost 10) | Bebas ketergantungan kompilasi native C++/node-gyp di Windows maupun Linux container, tetap kuat & mudah dijelaskan. |
| Pembatalan Pelunasan (`PATCH /settlements/:id/cancel`) | Menghapus baris `PENDING_CONFIRMATION` (termasuk pasangan OFFSET-nya) dan membersihkan file bukti | Enum `SettlementStatus` hanya memiliki `PENDING_CONFIRMATION`, `CONFIRMED`, `REJECTED`. Menghapus pengajuan yang dibatalkan langsung membebaskan kuota reservasi dan membuka kembali kunci edit pengeluaran jika tidak ada pending lain. |
| Privasi `GET /users/search` | Non-teman hanya mengembalikan tepat 4 field (`id`, `name`, `username`, `avatarPath`); teman yang sudah `ACCEPTED` juga menyertakan `email` | Mematuhi batas privasi ketat spesifikasi tanpa membocorkan email non-teman. |
| Re-request Pertemanan Setelah `REJECTED` | Memperbarui baris `Friendship` yang sama (mengubah `requesterId`, `addresseeId`, `status = PENDING`) | Menjaga invarian 1 baris per pasangan pengguna tak berurutan tetap konsisten. |
| Pengisian `OCR_MOCK=true` di API | Saat `OCR_MOCK=true`, `ReceiptScannerService` langsung mengembalikan respons mock deterministik tanpa mewajibkan proses FastAPI menyala; saat `OCR_MOCK=false`, meneruskan multipart ke `OCR_SERVICE_URL/scan` (timeout 90 detik) | Memastikan pengalaman dev lokal mulus baik dengan maupun tanpa proses Python berjalan, sambil tetap menyediakan implementasi FastAPI `services/ocr` lengkap (yang juga mendukung `OCR_MOCK=true` dan inference Donut CORD-v2). |
| Koneksi Database Lokal Tanpa Docker | Mendukung penuh baik Docker Compose (`5432` + `5433`) maupun PostgreSQL 16 lokal (2 DB `bayarenrek_dev` & `bayarenrek_test` di port `5432`) via `DATABASE_URL` & `DATABASE_URL_TEST` | Sepenuhnya *env-driven* sehingga tidak memerlukan perubahan kode apa pun. |
