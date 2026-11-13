# KasirPro

POS untuk operasional kafe dengan database PostgreSQL lokal. Aplikasi dipakai oleh Waiters, Barista untuk area Bar dan Kitchen, serta monitor TV. UI menggunakan React, TypeScript, dan Tailwind CSS.

## Hak akses

| Role | Akses |
|---|---|
| Waiters | Orders, menu dan harga, pembayaran, riwayat order, laporan, dan audit |
| Joseph Sterling (`kamalorangasik@gmail.com`) | Role Waiters dengan hak tambahan untuk persetujuan akun staf |
| Barista | Workspace antrean Bar dan Kitchen, proses item, checklist ready bersama, dan penyelesaian order |
| TV Bar / Kitchen | Monitor antrean baca-saja |

Akun Joseph Sterling adalah akun Waiters tetap yang dilindungi. Staf baru mendaftar lalu menunggu persetujuan melalui **Akun Staff & Pengguna**. Akun Google hanya bisa masuk jika emailnya sudah terdaftar dan akun telah disetujui.

## Pembayaran

- **Tunai:** pilih menu, masukkan uang diterima, lihat kembalian, lalu tekan **Buat pesanan**. Order dicatat lunas dan masuk antrean proses.
- **QRIS:** tekan **Pembayaran QRIS** untuk membuka Midtrans Snap. Setelah status pembayaran terkonfirmasi, tekan **Buat pesanan**. Order baru dicatat lunas dan masuk antrean pada langkah ini.
- Struk dicetak otomatis setelah order dibuat. Struk berisi dua salinan untuk customer dan staf.

## Menjalankan secara lokal

1. Buat database PostgreSQL lokal bernama `kasirpro`.
2. Salin `backend/.env.example` menjadi `backend/.env`; isi `DATABASE_URL`, `JWT_SECRET`, serta key Midtrans.
3. Salin `frontend/.env.example` menjadi `frontend/.env`; isi URL API dan Client Key Midtrans.
4. Untuk Google OAuth, buat OAuth Client ID bertipe Web. Tambahkan origin `http://127.0.0.1:5174` sebagai JavaScript origin, lalu isi Client ID yang sama pada `GOOGLE_CLIENT_ID` di backend dan `VITE_GOOGLE_CLIENT_ID` di frontend.
5. Dari folder `backend`, jalankan `npm install`, lalu `npm run db:migrate` untuk database kosong atau `npm run db:seed` untuk menambah katalog awal.
6. Jika memperbarui database lama, dari `backend` jalankan `npm run db:merge-cashier-role` agar akun lama ber-role Cashier menjadi Waiters.
7. Terminal pertama: dari `backend`, jalankan `npm run dev`.
8. Terminal kedua: dari `frontend`, jalankan `npm install` lalu `npm run dev`.
9. Buka `http://127.0.0.1:5174`.

Jangan commit atau mengirim file `.env`. Gunakan file `.env.example` sebagai daftar nama konfigurasi tanpa memasukkan key asli.

## Perintah

Backend: `npm run dev`, `npm run typecheck`, `npm run db:seed`, `npm run db:verify`.

Frontend: `npm run dev`, `npm run build`, `npm run preview`.
