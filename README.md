# PANDAWA — Platform Administrasi & Pengadaan Barang/Jasa Desa

**PANDAWA** adalah aplikasi web & PWA (*Progressive Web App*) untuk membantu Pemerintah Desa mengelola administrasi Pengadaan Barang/Jasa (PBJ) secara tertib, cepat, dan siap audit—mulai dari pencatatan kegiatan & pagu anggaran, transaksi pengadaan, notulensi & daftar hadir, daftar penerimaan honorarium (PPh 21), hingga cetak berkas SPJ format A4.

## Fitur Utama

- **Multi-Desa Terisolasi (License Key per Desa)**: Setiap desa mendapatkan tautan khusus, kode lisensi unik, dan basis data Google Sheets (15 tabel) terpisah sehingga data antar desa terpagari penuh.
- **Portal Super Admin**: Pengelolaan direktori desa, penerbitan & reset License Key, pengaturan masa berlaku lisensi, serta sinkronisasi Basis Data Induk (`DIREKTORI_DESA`) secara terpusat.
- **Manajemen PBJ Lengkap**:
  - Kegiatan & Rincian Belanja (perhitungan pagu dan sisa pagu otomatis)
  - Transaksi Pengadaan Barang/Jasa & penomoran surat otomatis
  - Notulensi & Daftar Hadir kegiatan desa (4-in-1)
  - Daftar Penerimaan Honorarium & perhitungan PPh 21
- **Pusat Cetak Dokumen A4**: Menghasilkan surat penawaran, berita acara, daftar hadir, dan berkas administrasi PBJ siap cetak A4 dan ekspor PDF sesuai tata naskah resmi desa.
- **Dukungan PWA (Desktop & Mobile)**: Dapat dipasang langsung di laptop (Windows/Mac via Chrome/Edge) maupun ponsel (Android/iOS) dengan ikon aplikasi mandiri dan indikator mode offline.

## Deploy Gratis ke GitHub & Netlify (atau Vercel)

1. Simpan kode proyek ini ke repositori GitHub (disarankan **Private Repository**).
2. Masuk ke [Netlify](https://app.netlify.com) menggunakan akun GitHub → klik **Add new site** → **Import an existing project** → pilih repo GitHub Anda (atau impor di [Vercel](https://vercel.com)).
3. Atur **Environment Variables** berikut sebelum/sesudah deploy:
   - `ADMIN_EMAIL` — Email Super Admin terdaftar
   - `ADMIN_PASSCODE` — Kata sandi Super Admin
   - `OPERATOR_PASSCODE` — Kata sandi akses Operator bawaan
   - `SUPER_ADMIN_WEBHOOK_URL` — URL Web App Basis Data Induk (`DIREKTORI_DESA`)
   - `SESSION_SECRET` — Kunci acak minimal 32 karakter untuk keamanan sesi login
   - `SUPER_ADMIN_REGISTRY_KEY` *(opsional)* — Kunci tambahan sinkronisasi basis data induk
4. Klik **Deploy**. Pengaturan build (`npm run build`, output `dist`), routing API (`/api/*`), dan header PWA terbaca otomatis dari `netlify.toml` (atau `vercel.json`).

## Menjalankan Secara Lokal

```bash
npm install
cp .env.example .env
npm run dev
```

Aplikasi berjalan secara default pada `http://localhost:3000`.
