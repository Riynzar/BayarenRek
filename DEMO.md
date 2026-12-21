# Panduan Demo Video — BayarenRek!

> **"Tak Talangi Sek, Tapi Bayaren Rek!"**
> Semua langkah di bawah dijalankan **100% lokal** dengan data seed (`pnpm db:seed`).

## Persiapan Sebelum Rekam

1. Pastikan PostgreSQL lokal berjalan dan jalankan seed ulang agar kondisi awal bersih:
   ```powershell
   pnpm db:seed
   ```
2. Jalankan backend API (`http://localhost:4000`) dan frontend web (`http://localhost:3000`):
   ```powershell
   # Terminal 1
   pnpm dev:api
   # Terminal 2
   pnpm dev:web
   ```
3. Buka dua profil/window browser (misalnya Window 1 untuk **Abdul**, Window 2 Incognito untuk **Andi**) agar proses konfirmasi & notifikasi real-time terlihat jelas.
4. *(Opsional)* Buka Swagger UI di `http://localhost:4000/docs` untuk memperlihatkan dokumentasi kontrak API lengkap.

---

## Pemetaan User Story ke Langkah Demo

### US-1 — Akun, Profil & Keamanan Sesi
- **Akun:** Daftar akun baru di `/register` (atau tunjukkan validasi password & username) lalu login sebagai **Abdul** (`abdul@demo.com` / `Password123!`) di `/login`.
- **Highlight:** Buka DevTools -> Application -> Cookies -> tunjukkan `access_token` (`HttpOnly`, `Path=/`) dan `refresh_token` (`HttpOnly`, `Path=/auth`), serta `localStorage` bersih tanpa token.
- **Profil:** Buka `/settings`, ubah nama tampilan dan unggah foto avatar (JPG/PNG/WEBP <= 2MB), tunjukkan avatar ter-render lewat endpoint terlindungi `GET /files/avatars/:id`.

### US-2 — Pertemanan & Privasi
- **Halaman:** `/friends`
- **Langkah:**
  1. Ketik username pengguna yang belum berteman di kolom **Cari Pengguna Baru** -> tunjukkan hanya `name`, `username`, dan `avatar` yang tampil (email disembunyikan).
  2. Kirim permintaan pertemanan -> pindah ke tab **Permintaan Masuk** di akun lawan -> klik **Terima** (atau kirim balik agar *auto-accept*).

### US-3 — Grup Patungan & Event
- **Halaman:** `/groups` -> klik grup **Anak Kos** (`/groups/seed_group_anak_kos`).
- **Langkah:**
  1. Tunjukkan daftar anggota (`Andi` sebagai `ADMIN`, `Abdul` & `Budi` sebagai `MEMBER`).
  2. Tunjukkan 2 event seed terbuka: **Makan Penyetan Cak Slamet** (Event A) dan **Ngopi & Nugas Bareng** (Event B).
  3. Coba kotak pencarian (`q`), filter status (`OPEN` / `SETTLED`), dan filter rentang tanggal.
  4. *(Opsional RBAC)* Di akun Andi (`ADMIN`), klik **Tambah Event** atau edit deskripsi grup; tunjukkan anggota dengan saldo belum lunas tidak bisa dikeluarkan/keluar (muncul pesan error 409).

### US-4 — Split Bill Rata (`EQUAL`) & Per Item (`ITEMIZED`)
- **Halaman:** `/events/seed_event_ngopi_nugas`
- **Langkah:**
  1. Tunjukkan pengeluaran **Kopi Susu & Camilan Kedai** (`ITEMIZED`): subtotal Rp36.000 + Pajak Rp3.000 = Rp39.000 terbagi pas Rp13.000 per orang (`Andi`, `Abdul`, `Budi`), termasuk item patungan *Kentang Goreng Share* yang ditanggung berdua.
  2. Klik **Catat Pengeluaran**, coba mode **Bagi Rata (EQUAL)** dengan nominal ganjil (misal Rp10.000 untuk 3 orang -> Rp3.334 + Rp3.333 + Rp3.333 = Rp10.000 tepat) + unggah foto struk.
  3. Klik **Lihat Struk** untuk memverifikasi streaming gambar terproteksi (`GET /files/receipts/:expenseId`).

### US-5 — Auto-Scan Struk Belanja (OCR)
- **Halaman:** `/events/seed_event_ngopi_nugas`
- **Langkah:**
  1. Klik tombol **Scan Struk**.
  2. Pilih gambar struk -> klik **Mulai Scan Struk** -> tunjukkan animasi garis *scanning* Soft Neubrutalism.
  3. Setelah selesai, form `ITEMIZED` otomatis terisi daftar item hasil scan (`Es Kopi Susu Gula Aren`, `Nasi Goreng Jawa`, `Kentang Goreng Share`).
  4. Tunjukkan pengguna tetap bisa mengedit harga/qty dan memilih siapa yang menanggung tiap item sebelum klik **Simpan Pengeluaran**.

### US-7 — Potong Utang Silang Lintas Event (**OFFSET**)
- **Akun:** **Abdul** (`abdul@demo.com`) di Window 1, **Andi** (`andi@demo.com`) di Window 2.
- **Halaman:** `/debts` ("Utang Saya")
- **Langkah:**
  1. Di akun **Abdul**, tunjukkan ringkasan silang dengan **Andi Pratama**:
     - Event A (*Makan Penyetan Cak Slamet*): Andi berutang ke Abdul **Rp15.000**
     - Event B (*Ngopi & Nugas Bareng*): Abdul berutang ke Andi **Rp13.000**
  2. Klik tombol **Bayar dengan Sisa Utang (Maks Rp13.000)** -> nominal otomatis terisi `13000` -> klik **Ajukan Offset Sekarang**.
  3. Pindah ke Window 2 (**Andi**), buka `/debts` (atau klik notifikasi lonceng).
  4. Di bagian **Menunggu Konfirmasi Kamu**, klik **Konfirmasi LUNAS**!
  5. **Highlight:** Animasi konfeti muncul! Kedua record `OFFSET` berubah menjadi `CONFIRMED` dalam 1 transaksi atomik -> sisa utang Abdul di Event B jadi **Rp0**, dan utang Andi ke Abdul di Event A otomatis turun dari Rp15.000 menjadi **Rp2.000**!

### US-6 — Pelunasan Transfer, Bukti Bayar & Auto-`SETTLED`
- **Akun:** **Budi** (`budi@demo.com`) atau **Andi** (`andi@demo.com`) untuk melunasi sisa **Rp2.000** di Event A.
- **Langkah:**
  1. Dari `/debts`, klik **Bayar** pada sisa Rp2.000 Event A -> unggah foto bukti transfer -> klik **Kirim Bukti Bayar**.
  2. Pindah ke akun **Abdul** -> klik **Bukti** untuk melihat gambar bukti -> klik **Konfirmasi LUNAS** (konfeti muncul!).
  3. Buka `/events/seed_event_makan_malam` -> status event otomatis berubah dari `BELUM LUNAS` (`OPEN`) menjadi **`LUNAS` (`SETTLED`)** dan seluruh saldo anggota bernilai `Rp0`!
  4. Tunjukkan tombol edit/hapus pengeluaran pada event yang sudah memiliki pelunasan terkunci (409).

### US-8 — Notifikasi 3 Kanal, Cron & Pengujian Otomatis
- **Halaman:** Dropdown lonceng di navbar, `/notifications`, dan `/settings`.
- **Langkah:**
  1. Klik ikon lonceng -> tunjukkan badge belum dibaca, filter tipe & status baca di `/notifications`, lalu klik **Tandai Semua Dibaca**.
  2. Di `/settings`, tunjukkan toggle **Notifikasi Web Push** (terhubung ke `/sw.js` dan VAPID key).
  3. Tunjukkan terminal menjalankan `pnpm test:cov` (coverage >= 70% untuk branches, functions, lines, statements) dan `pnpm build`.
