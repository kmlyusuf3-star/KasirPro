# CafePro-X

CafePro-X adalah versi mandiri POS kafe yang mengambil pola alur order dan hak akses dari PWA JajanBuah. Folder, database, cookie sesi, dan port pengembangan dibuat terpisah agar project CafePro yang sudah ada tetap utuh.

## Hak akses

| Fitur | Owner | Cashier / Waiters | Barista / Cook | TV Bar / Kitchen |
|---|---:|---:|---:|---:|
| Ringkasan, Kanban, dan daftar order | Ya | Ya | Workspace saja | Monitor saja |
| Input order dan pembayaran | Ya | Ya | Tidak | Tidak |
| Katalog menu, paket, harga, stok | Ya | Ya | Tidak | Tidak |
| Laporan dan analitik | Ya | Ya | Tidak | Tidak |
| Workspace Barista / Cook | Ya | Ya | Layar utama | Tidak |
| Monitor TV Bar / Kitchen | Ya | Ya | Tidak | Layar utama |
| Pengguna, persetujuan, role, shift | Ya | Tidak | Tidak | Tidak |
| Activity log dan audit | Ya | Tidak | Tidak | Tidak |
| Ubah logo dan branding | Ya | Tidak | Tidak | Tidak |

Owner pertama yang dibuat saat setup ditandai sebagai Owner utama dan dilindungi dari perubahan akses serta penghapusan. Pendaftaran staf tersedia untuk Cashier, Barista, dan TV; akun berstatus menunggu persetujuan dan tidak dapat login sebelum disetujui Owner.

## Fitur

- **Order:** dashboard Kanban, pencarian, filter stasiun dan Barista/Cook, penugasan Barista, refresh, pembuatan order, tautan portal pelanggan, manifest CSV, dan cetak melalui dialog browser/PDF.
- **Alur order:** Order baru → Menunggu pembayaran → On process → Ready to serve → Done/served. Owner dan Cashier dapat mengembalikan order ke tahap awal; pembatalan mengembalikan stok menu.
- **Pembayaran:** pembayaran tunai/QRIS/kartu/e-wallet dicatat saat checkout di keranjang POS; pembayaran portal pelanggan dapat diverifikasi; tersedia riwayat transaksi, cetak struk thermal 57×50 mm, label, dan tautan WhatsApp.
- **Portal pelanggan:** buka `/order` untuk memilih menu/paket, jumlah, prioritas, dan catatan; buka `/payment?id=<ID order>` untuk mengirim bukti pembayaran.
- **Katalog:** menu tunggal dan paket bundling, kategori, harga, gambar, stasiun Bar/Kitchen, stok, aktivasi/nonaktif, ekspor CSV, dan histori harga dengan alasan perubahan.
- **Workspace Barista / Cook:** antrean order lunas, tombol On process dan Order Ready, ringkasan beban kerja, refresh otomatis, dan permintaan bantuan ke Owner/Cashier.
- **Monitor TV:** layar baca-saja dengan jam, jumlah order per tahap, beberapa order terbaru, beban stasiun, refresh otomatis, dan tombol layar penuh.
- **Laporan & audit:** omzet, jumlah order, menu terlaris, status, beban stasiun, order selesai per Barista, ekspor CSV, cetak/PDF, log aktivitas, riwayat order dan harga.
- **Pengaturan staf:** persetujuan/penolakan, ubah role/shift/status, reset password staf, hapus akun, dan perlindungan Owner utama.
- **Fitur staf:** notifikasi baca/belum dibaca, profil, foto, ID akun, ganti password, tema terang/gelap, logout, dan instalasi PWA pada browser yang mendukung.
- **Pemulihan akses Owner:** dari layar login pilih “Lupa password Owner?”, lalu masukkan kunci pemulihan lokal, email baru, dan password baru. Buat kunci acak minimal 32 karakter (PowerShell: `node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"`), simpan sebagai `OWNER_RECOVERY_KEY` di `backend/.env`, lalu restart backend. Kunci ini tidak dikirim lewat email dan jangan dibagikan.

## Stack

- React + Vite + TypeScript, Tailwind CSS v4, komponen UI lokal bergaya shadcn/ui.
- React Context untuk sesi, Axios untuk REST API, dan Zod untuk validasi.
- Node.js + Express + TypeScript, JWT dalam cookie HttpOnly, bcrypt untuk hash password, dan middleware role.
- Prisma ORM 8 + PostgreSQL lokal.

## Menjalankan secara lokal

1. Buat database PostgreSQL lokal baru bernama `cafepro_x`. Gunakan database terpisah ini agar data CafePro yang lama tidak tersentuh.
2. Salin `backend/.env.example` menjadi `backend/.env`.
3. Isi password PostgreSQL, `JWT_SECRET` acak minimal 32 karakter, dan `OWNER_RECOVERY_KEY` acak minimal 32 karakter. Simpan kunci pemulihan secara pribadi; jangan commit atau kirim `backend/.env`.
4. Dari folder `backend`, jalankan `npm install`, lalu `npm run db:migrate` untuk membuat skema dan mengisi menu awal CafePro-X. Jika database sudah pernah dimigrasikan, jalankan `npm run db:seed` untuk menambah katalog yang belum ada.
5. Terminal pertama: `cd backend` lalu `npm run dev` (port `3010`).
6. Terminal kedua: `cd frontend` lalu `npm install` dan `npm run dev` (port `5174`).
7. Buka `http://127.0.0.1:5174`. Setup pertama meminta pembuatan Owner utama.

Portal pelanggan tersedia pada `http://127.0.0.1:5174/order` dan portal pembayaran pada `http://127.0.0.1:5174/payment`. Untuk menguji instalasi PWA, jalankan build/preview atau gunakan localhost pada browser yang mendukung instalasi.

## Perintah

Backend: `npm run dev`, `npm run typecheck`, `npm run contract:emit`, `npm run db:plan -- --name <nama>`, `npm run db:migrate`, `npm run db:seed`, `npm run db:verify`.

Frontend: `npm run dev`, `npm run build`, `npm run preview`.

## Catatan operasional

- Database dan sesi CafePro-X memakai nama/port sendiri. Jangan arahkan `DATABASE_URL` ke database CafePro lama.
- Bukti pembayaran dan logo disimpan pada PostgreSQL lokal sebagai gambar terenkode; unggahan dibatasi ukurannya.
- Pencatatan QRIS/kartu/tunai adalah pencatatan POS lokal, belum terhubung ke payment gateway. Tautan WhatsApp disiapkan di browser dan belum mengirim pesan otomatis.
- Tampilan offline memakai app shell PWA; data transaksi tetap memerlukan backend dan PostgreSQL yang aktif.
