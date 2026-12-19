# Changelog — LAZISMU SAD

Seluruh perubahan penting pada sistem dicatat di dokumen ini mengikuti format [Keep a Changelog](https://keepachangelog.com/id-ID/1.1.0/) dan konvensi [Semantic Versioning](https://semver.org/lang/id/):

- **`MAJOR`** (`X.0.0`): Perubahan besar / perpindahan fase arsitektur (misal `2.0.0` untuk peluncuran Fase 2 Modul HR & Absensi).
- **`MINOR`** (`1.X.0`): Penambahan fitur baru yang kompatibel dengan versi sebelumnya.
- **`PATCH`** (`1.1.X`): Perbaikan bug, penyesuaian tampilan kecil, atau optimasi query.

> **Sumber Versi Tunggal**: Saat menaikkan versi, perbarui juga [`version.json`](./version.json) (yang otomatis dibaca oleh API `/api/version` dan badge versi di sidebar web) serta field `version` di `backend/package.json` dan `frontend/package.json`.

---

## [1.22.0] — 2026-12-19
### Ditambahkan (*Added*)
- **Filter Lengkap di SDM → Data Karyawan (HR)** (`GET /api/employees` & UI):
  - Pencarian cepat (Nama, NIP, Email, No. HP, dan Username login).
  - Filter dropdown: **Cabang**, **Direktorat**, **Divisi**, **Jabatan**, **Status Kepegawaian**, **Akun & Role** (Punya Akun / Tanpa Akun / per Role spesifik), **Foto Wajah** (Face Ready / Belum Ada Foto), dan **Batas Login / Tanggal Selesai** (Tanpa Batas / Ada Tanggal Selesai / Melewati Tanggal Selesai).
  - Ringkasan jumlah hasil (Total, Face Ready, Punya Akun) & tombol **Reset** cepat.

---

## [1.21.0] — 2026-12-19
### Ditambahkan (*Added*)
- **Role Bawaan `Karyawan (Self-Service)` (`EMPLOYEE`) & Permission `profile.self`**:
  - Role khusus karyawan biasa agar dapat login dan hanya mengakses halaman **My Profile** (update profil, ganti password, foto wajah Face Recognition, dan fondasi Absensi HR Fase 2) tanpa akses ke data donasi, donatur, maupun keuangan.
  - Otomatis mengarahkan user tanpa izin `dashboard.view` dari halaman utama (`/`) langsung ke `/my-profile`.
- **Pengaturan Multi-Role Langsung di Tambah & Edit Data Karyawan**:
  - Checklist **Role Akses Karyawan** (`loginRoleIds`) kini tersedia untuk pembuatan akun baru maupun pengeditan role karyawan yang sudah memiliki akun (mendukung multi-role, misal `Karyawan (Self-Service)` + `Role Export`).
  - Kolom **Akun User** pada tabel **Data Karyawan** kini menampilkan badge role aktif di bawah username.

---

## [1.20.0] — 2026-12-19
### Ditambahkan (*Added*)
- **Tanggal Selesai Karyawan (`employees.end_date`) & Batas Login Otomatis**:
  - Menambahkan field **Tanggal Selesai** di **SDM → Data Karyawan** (ditampilkan di tabel karyawan & **My Profile**).
  - Bila diisi, tanggal tersebut otomatis menjadi batas akhir akses login sistem bagi karyawan yang bersangkutan (tersinkronisasi ke `users.active_until` dan dicek di `checkUserActivePeriod` saat login & setiap request API). Bila dikosongkan, akses login tidak dibatasi tanggal (*Unlimited*).

---

## [1.19.0] — 2026-12-19
### Ditambahkan (*Added*)
- **Nama Atasan Langsung (`employees.manager_id`)**: Relasi hierarki atasan langsung di **SDM → Data Karyawan** (ditampilkan di tabel Data Karyawan & halaman **My Profile**).
- **Pengaturan User & Password Login di Data Karyawan**: Form Tambah/Edit **Data Karyawan** kini menyediakan blok **Akun Login Sistem** (*Username*, *Password*, dan *Role Awal*) untuk langsung membuat akun login baru atau memperbarui username/reset password karyawan yang sudah memiliki akun.

---

## [1.18.1] — 2026-12-19
### Ditambahkan (*Added*)
- Menambahkan field input **Email Karyawan** pada form Tambah/Edit **Data Karyawan (HR)** serta menampilkannya di kolom **Kontak** tabel karyawan.

---

## [1.18.0] — 2026-12-19
### Ditambahkan (*Added*)
- **Foto Wajah Karyawan (Face Recognition Ready)**: Endpoint `POST/DELETE /api/employees/:id/photo` (tersinkronisasi dengan `users.photo_url`), kolom avatar & badge **`Face Ready`** di **SDM → Data Karyawan**, serta modal ambil foto langsung dari **Kamera** maupun **Upload**.
- **Halaman `My Profile` (`/my-profile`)**: Tersedia bagi seluruh user (menu **Utama → My Profile** & klik kartu profil di sidebar) untuk memperbarui data pribadi (Nama, Email, No. HP), ganti password, melihat detail kepegawaian/penempatan, serta mengambil atau mengunggah foto wajah dengan komponen kamera WebRTC berbingkai panduan oval (*Face Alignment Guide*).

---

## [1.17.0] — 2026-12-19
### Ditambahkan (*Added*)
- **Template Import Excel Mutasi Bank (`GET /api/mutations/import-template.xlsx`)**: File `.xlsx` siap isi dengan header standar (`Tanggal`, `Nominal`, `Keterangan`, `No. Referensi`), 2 baris contoh, serta sheet **Panduan Pengisian**.
- **Import File Excel Mutasi Bank (`POST /api/mutations/import-excel`)**: Unggah file `.xlsx` langsung dari halaman **Buku Mutasi Bank & Rekonsiliasi** dengan deteksi otomatis kolom, parsing tanggal & nominal fleksibel (termasuk format ribuan Indonesia), deteksi duplikat **No. Referensi** per rekening, dan pencatatan Audit Log.

---

## [1.16.0] — 2026-12-19
### Ditambahkan (*Added*)
- **Role Export (`EXPORT_DATA`) & Izin `export.excel`**:
  - Menambahkan permission `export.excel` dan role khusus **Role Export** (`EXPORT_DATA`), serta upgrade form **User & Mutasi Counter** menjadi *multi-role checklist* agar admin bisa menambahkan **Role Export** ke user mana pun tanpa menghilangkan role utamanya.
- **Export Excel (`.xlsx`) Terproteksi RBAC & Audit Log**:
  - **Data Setoran / Mutasi Bank**: `GET /api/mutations/export.xlsx` + tombol **Export Excel** di **Buku Mutasi Bank & Rekonsiliasi** (mengikuti filter aktif).
  - **Data Transaksi Donasi**: `GET /api/donations/export.xlsx` + tombol **Export Excel** di **Transaksi Donasi** (mengikuti seluruh filter aktif).
  - **Data Donatur**: `GET /api/donors/export.xlsx` + tombol **Export Excel** di **Data Donatur** (mengikuti pencarian aktif).
  - Seluruh tombol & endpoint hanya dapat diakses oleh user dengan **Role Export** (`export.excel` / Super Admin) dan setiap unduhan otomatis dicatat di **Audit Log**.

---

## [1.15.1] — 2026-12-19
### Diubah (*Changed*)
- Menghapus dropdown filter **Kategori Donatur** dari panel filter halaman **Transaksi Donasi**.

---

## [1.15.0] — 2026-12-19
### Ditambahkan (*Added*)
- **Filter Lengkap Transaksi Donasi & Laporan PDF**: Menambahkan filter **Rentang Tanggal**, **Donatur / Kwitansi**, **Jenis Donasi (Kategori Dana)**, **Akad PSAK 109**, **Campaign / Program**, **Kategori Donatur (Prioritas)**, dan **Rentang Nominal Donasi (Min – Maks)** pada API `GET /api/donations`, `GET /api/donations/report.pdf`, serta panel filter terpadu di halaman **Transaksi Donasi** lengkap dengan penyaringan berjenjang & tombol **Reset**.

---

## [1.14.1] — 2026-12-19
### Ditambahkan (*Added*)
- **Filter Lengkap Buku Mutasi Bank & Rekonsiliasi**: Filter berdasarkan **Rentang Tanggal**, **Rekening Bank**, **Keterangan / Berita Transfer / Referensi**, dan **Rentang Jumlah (Min – Maks)** pada API `GET /api/mutations` dan panel filter terpadu di halaman Mutasi Bank (aktif di kedua tab: *Semua Mutasi* & *Suggest Matching Tagging*), lengkap dengan tombol **Reset**.

---

## [1.14.0] — 2026-12-19
### Ditambahkan (*Added*)
- **Tab `Suggest Matching (Tagging)` & Match Massal Mutasi Bank**:
  - Endpoint `POST /api/mutations/bulk-allocate` (maksimal 200 mutasi per batch) untuk mencocokkan banyak mutasi bank sekaligus menjadi `MATCHED` dengan donasi berstatus `REQUEST_SETTLE` (tetap mengikuti pengesahan 2-tahap Tim Keuangan) dan catatan Audit Log.
  - Tab khusus **Suggest Matching (Tagging)** di **Buku Mutasi Bank & Rekonsiliasi** berisi checklist massal (otomatis tercentang untuk kecocokan tunggal), dropdown pilihan donatur saran & akad default rekening bank per baris, ringkasan nominal terpilih, dan tombol **Match Massal**.

---

## [1.13.0] — 2026-12-19
### Ditambahkan (*Added*)
- **Tagging Mutasi Bank di Data Donatur (`donors.bank_tagging`)**: Input manual multi-kata kunci dipisah koma (misal `DELTASINDO, PT DELTA, SITI AMINAH`) di Tambah/Edit Donatur, tampil di tabel & Profil 360° Donatur, ikut dicari di kotak pencarian donatur, dan didukung di Impor CSV (`tagging`).
- **Suggest Matching Otomatis di Buku Mutasi Bank & Rekonsiliasi**:
  - Setiap mutasi `UNMATCHED` / `PARTIAL` otomatis dicocokkan berita transfer & nomor referensinya terhadap Tagging Donatur (tidak peka huruf besar/kecil, minimal 3 karakter per tag, diurutkan dari kecocokan paling spesifik).
  - Menampilkan badge **Saran Tagging** 1-klik langsung di tabel mutasi, tombol filter **Saran Tagging**, prioritas **`★ Cocok Tagging`** pada saran donasi existing, kotak **Suggest Matching Donatur** di modal Match/Alokasi, serta **Akad Donasi otomatis mengikuti Akad default Rekening Bank** yang bersangkutan.

---

## [1.12.1] — 2026-12-19
### Diperbaiki (*Fixed*)
- **Pencarian `Hamba Allah (Anonim)` di Transaksi Donasi**: Pencarian teks bebas pada `GET /api/donations` dan `GET /api/donations/report.pdf` kini turut mencocokkan transaksi anonim (`isAnonymous = true`) saat kata kunci mengandung `hamba` atau `anonim`.

---

## [1.12.0] — 2026-12-19
### Ditambahkan (*Added*)
- **Pengesahan Settle Donasi pada Mutasi Bank `MATCHED`**: Endpoint `POST /api/mutations/:id/settle` (izin `donations.settle`) serta tombol **Settle Donasi** dan modal **Sahkan & Settle Donasi** di halaman **Buku Mutasi Bank & Rekonsiliasi** untuk mengesahkan transaksi donasi menjadi `SETTLE` (sah masuk keuangan), termasuk opsi memindahkan donasi `Hamba Allah` ke donatur tertentu sebelum disahkan.
- **Badge Status Donasi di Tabel Mutasi Bank**: Menampilkan badge status donasi (`NEW`, `REQ SETTLE`, `SETTLE`, `VOID`) langsung pada daftar alokasi setiap baris mutasi bank.

### Diubah (*Changed*)
- Proses **Match / Alokasi** maupun **Hamba Allah** pada Buku Mutasi Bank sekarang menetapkan status donasi menjadi `REQUEST_SETTLE` (bukan langsung `SETTLE`) agar pengesahan masuk keuangan tetap dilakukan secara eksplisit oleh Tim Keuangan melalui aksi **Settle Donasi** saat mutasi sudah `MATCHED`.

---

## [1.11.1] — 2026-12-19
### Ditambahkan (*Added*)
- **Pengaturan Pernyataan Hukum & Syariah Kuitansi BSZ**: Menambahkan kolom `organization_settings.receipt_disclaimer_text` dan editor teks di **SISTEM → Profil & Logo Organisasi**, terhubung otomatis ke kotak kiri bawah Kuitansi 1/2 A4 (dengan penyesuaian ukuran font otomatis agar tetap muat 1 halaman).

---

## [1.11.0] — 2026-12-19
### Ditambahkan (*Added*)
- **Template Default Pengiriman Kuitansi**: Kolom `receiptSubject` & `receiptBody` di `email_settings` dan editor template bervariabel (`{nama_donatur}`, `{kode_donatur}`, `{no_kuitansi}`, `{tanggal_donasi}`, `{rincian_donasi}`, `{total_donasi}`, `{terbilang}`, `{nama_organisasi}`) di **SISTEM → Pengaturan Email (SMTP)**.
- **Kirim Email Kuitansi (BSZ PDF) per Transaksi**: Endpoint `POST /api/email-reports/donations/:id/send-receipt` beserta tombol **Email** di **Transaksi Donasi** dan **Profil 360° Donatur** untuk mengirim langsung Kuitansi 1/2 A4 (PDF) ke email donatur.

### Diubah (*Changed*)
- Generator PDF Kuitansi 1/2 A4 diekstrak ke `backend/src/utils/donationReceiptPdf.ts` agar cetak web & lampiran email kuitansi identik.

---

## [1.10.0] — 2026-12-19
### Ditambahkan (*Added*)
- **Pengaturan Email (SMTP) & Template** (**SISTEM → Pengaturan Email (SMTP)**): Tabel `email_settings` dan API `/api/email-reports/settings` (siap untuk Sumopod SMTP maupun SMTP lainnya), dilengkapi tombol **Tes Koneksi SMTP**, **Kirim Email Uji Coba**, pengaturan jeda antar email (anti-spam), dan template subjek/isi email dengan variabel dinamis.
- **Email Laporan Donasi Massal** (**Penghimpunan & CRM → Email Laporan Donasi**):
  - Pencarian donatur berdasarkan **rentang tanggal donasi**, **multi-pilih Jenis Donasi (Akad PSAK 109)**, dan **Cabang** (menghitung transaksi aktif `NEW + REQUEST_SETTLE + SETTLE`, tanpa `VOID`).
  - **Cek / View Data** sebelum kirim: ringkasan donatur ber-email valid vs tanpa email, seleksi massal/parsial, tombol **Preview PDF** per donatur, **Preview/Edit Isi Email**, dan **Kirim Test Email + PDF**.
  - **Antrean Pengiriman Background & Log**: Tabel `email_batches` & `email_batch_items` dengan progress bar live, log status (`SENT` / `FAILED`) per donatur, serta tombol **Kirim Ulang yang Gagal**.

### Diubah (*Changed*)
- Generator PDF Laporan Donasi Donatur diekstrak ke `backend/src/utils/donorStatementPdf.ts` dengan dukungan filter multi-jenis donasi (`fundTypeIds`) agar hasil preview dan lampiran email massal 100% identik.

---

## [1.9.1] — 2026-12-19
### Diperbaiki (*Fixed*)
- **Catatan Kaki Kuitansi 1/2 A4**: Menyesuaikan ukuran font otomatis dan pemecahan 2 baris rapi pada catatan kaki (`Metode`, `Lokasi`, `Petugas`, `Status`) di `GET /api/donations/:id/receipt.pdf` agar tidak pernah terpotong di tepi kanan maupun memicu halaman kedua.

---

## [1.9.0] — 2026-12-19
### Ditambahkan (*Added*)
- **Tanda Tangan Digital User (Mode Hybrid)**: Kolom `users.signature_url` beserta endpoint `POST/DELETE /api/users/:id/signature` dan modal upload TTD di **USER → User & Mutasi Counter**.
- **Pengaturan Legalitas / SK Kemenag**: Kolom `organization_settings.legal_decree` di **SISTEM → Profil & Logo Organisasi** untuk panel kiri Kuitansi.
- **Tombol Cetak Kuitansi di Profil 360°**: Akses cetak Kuitansi 1/2 A4 (PDF) langsung di setiap baris riwayat donasi pada modal **Profil 360° Donatur**.

### Diubah (*Changed*)
- **Kuitansi / BSZ PDF 1/2 A4 (`GET /api/donations/:id/receipt.pdf`)**: Didesain ulang mengikuti format A5 Landscape (1/2 A4) dengan tema aksen **Oranye LAZISMU**, menampilkan seluruh item donasi dalam 1 transaksi (*multi-item*), total nominal & **Terbilang** otomatis, 3 pernyataan hukum BSZ (Nishab & Haul, Lampiran SPT PER-11/PJ/2018, Anti TPPU UU No. 8 Tahun 2010), serta tanda tangan kolom **Penerima** secara **Hybrid** (TTD & nama user penerima bila tersedia, otomatis *fallback* ke TTD Pimpinan Cabang bila belum diupload).

---

## [1.8.0] — 2026-12-19
### Ditambahkan (*Added*)
- **Pengaturan Teks Laporan Donasi**: Kolom `fax`, `reportPrayerText`, `reportPrayerSource`, `reportThankYouText`, dan `reportCsNote` pada `organization_settings`, dapat diubah langsung di **SISTEM → Profil & Logo Organisasi**.
- **Laporan Donasi Donatur per Periode (`GET /api/donors/:id/statement.pdf`)**: Layout A4 Portrait tema Oranye LAZISMU dengan Logo Organisasi, header *Rahasia / Pribadi*, ID Donatur & NPWZ, `Page X of Y`, blok Doa/Ayat, tabel Perincian Donasi (`Tgl. Transaksi`, `Tgl. Posting`, `Jenis Donasi`, `Jumlah Donasi`), Rekapitulasi 6 Kategori otomatis, Ucapan Terima Kasih, dan footer `HEAD OFFICE` (tanpa tanda tangan pimpinan).
- **Tombol Cetak di Profil 360° Donatur**: Tombol **Cetak Laporan Donasi (PDF)** yang otomatis mengikuti filter rentang tanggal, akad, dan program aktif.

---

## [1.7.2] — 2026-12-19
### Ditambahkan (*Added*)
- **Filter Profil 360° Donatur**: Filter berdasarkan rentang tanggal (default **1 Januari tahun berjalan s/d hari ini**), **Akad PSAK 109**, dan **Program / Campaign** di API `GET /api/donors/:id` dan modal Profil 360°, lengkap dengan tombol cepat *Tahun Berjalan* & *Semua Periode* serta perbandingan total sepanjang masa (`lifetimeSummary`).

---

## [1.7.1] — 2026-12-19
### Ditambahkan (*Added*)
- **Status Donasi di Profil 360° Donatur**: Menampilkan kolom badge status (`NEW`, `REQUEST VOID`, `VOID`, `REQUEST SETTLE`, `SETTLE`) dan penandaan visual untuk transaksi `VOID` pada riwayat donasi di modal Profil 360° Donatur.

---

## [1.7.0] — 2026-12-19
### Ditambahkan (*Added*)
- **Siklus Status Donasi 5 Tahap (`NEW`, `REQUEST_VOID`, `VOID`, `REQUEST_SETTLE`, `SETTLE`)**:
  - Input donasi baru (tunai maupun transfer) otomatis berstatus `NEW`.
  - Petugas lapangan dapat mengajukan **Request Void** (`POST /api/donations/:id/request-void`, wajib alasan) yang mengunci transaksi dari Batch Setoran.
  - **Tim Approval** (`APPROVAL_TEAM`, izin `donations.approve_void`) dapat menyetujui menjadi `VOID` (tidak dihapus fisik, otomatis keluar dari total laporan & blokir cetak BSZ) atau menolak kembali ke `NEW`.
  - **Batch Setoran Tunai** otomatis mengubah donasi tunai `NEW` → `REQUEST_SETTLE`; Tim Keuangan memverifikasi batch menjadi `SETTLE` atau menolak batch (`POST /api/deposits/:id/reject`) untuk mengembalikan donasi ke `NEW`.
  - Pencocokan **Mutasi Bank** 100% (atau tombol **Settle** manual bagi Tim Keuangan) otomatis mengubah donasi non-tunai menjadi `SETTLE`.
- **UI Transaksi Donasi & Dashboard**: Filter status cepat (*pills* dengan hitungan), aksi kontekstual per status & role, serta indikator antrean *Approval Void* dan *Request Settle* di Dashboard.

### Diubah (*Changed*)
- Seluruh 9.753 transaksi donasi historis hasil migrasi SQL Server dipetakan otomatis ke status `SETTLE`.
- Perhitungan total penghimpunan di Dashboard & Laporan PDF menghitung `NEW + REQUEST_SETTLE + SETTLE` (mengecualikan `VOID`).

---

## [1.6.1] — 2026-12-17
### Ditambahkan (*Added*)
- **Filter Rentang Tanggal Dashboard**: Parameter `dateFrom` & `dateTo` di `GET /api/dashboard/summary` dan bar filter di halaman Dashboard dengan default **1 Januari tahun berjalan s/d hari ini**, plus tombol cepat *Tahun Ini*, *Bulan Ini*, dan *Semua Periode*.

### Diubah (*Changed*)
- Grafik tren Dashboard otomatis beralih antara tampilan **Bulanan** (untuk rentang ≤ 18 bulan) dan **Tahunan** (untuk semua periode / lintas tahun).

---

## [1.6.0] — 2026-12-17
### Ditambahkan (*Added*)
- **Profil & Logo Organisasi Terpusat (`/settings/organization`)**: Tabel `organization_settings`, endpoint publik `GET /api/branding`, endpoint upload/hapus logo (`POST/DELETE /api/organization/settings/logo`), dan menu **SISTEM → Profil & Logo Organisasi**.
- **Laporan Donasi PDF Berkop (`GET /api/donations/report.pdf`)**: Tombol **Cetak Laporan PDF** di halaman Transaksi Donasi yang mencetak rekap & rincian transaksi sesuai filter aktif lengkap dengan kop Logo Organisasi.

### Diubah (*Changed*)
- **Branding Global Otomatis**: Halaman Login, Sidebar, Header Mobile, dan E-Kwitansi / BSZ PDF otomatis menampilkan Logo & Nama Organisasi yang diatur di Pengaturan Organisasi.

---

## [1.5.0] — 2026-12-17
### Ditambahkan (*Added*)
- **Upload Tanda Tangan Pimpinan Cabang**: Kolom `branches.headTitle` dan `branches.signatureUrl`, endpoint `POST/DELETE /api/organization/branches/:id/signature` (PNG/JPG maks 2 MB), serta kolom preview & modal Upload TTD di halaman **SDM → Cabang**.

### Diubah (*Changed*)
- **E-Kwitansi / BSZ PDF**: Menambahkan blok tanda tangan resmi pimpinan cabang di kanan bawah kuitansi yang otomatis merender gambar tanda tangan, jabatan, dan nama pimpinan cabang.

---

## [1.4.0] — 2026-12-17
### Ditambahkan (*Added*)
- **Entitas & Menu Direktorat (`/sdm/directorates`)**: Tabel `directorates` di MySQL, API CRUD lengkap (`GET`, `POST`, `PUT`, `DELETE` dengan proteksi bila masih digunakan karyawan + Audit Log), dan halaman **Direktorat** di grup menu **SDM**.
- **Kolom Direktorat di Data Karyawan**: Relasi `employees.directorateId`, kolom Direktorat pada tabel Data Karyawan, serta pilihan Direktorat di form Tambah & Edit Karyawan.

---

## [1.3.1] — 2026-12-17
### Ditambahkan (*Added*)
- **Counter / Lokasi Kerja (`/masters/counters`)** di grup **MASTER DATA** lengkap dengan Tambah, Edit, filter cabang, serta koordinat GPS & radius geofence.
- **Cabang (`/sdm/branches`)**, **Divisi (`/sdm/departments`)**, dan **Jabatan (`/sdm/positions`)** sebagai halaman mandiri di grup **SDM** lengkap dengan Tambah & Edit (serta endpoint `PUT` di backend).

### Diubah (*Changed*)
- Grup menu `CABANG` dilebur ke **MASTER DATA** (Counter) dan **SDM** (Cabang, Divisi, Jabatan).

---

## [1.3.0] — 2026-12-17
### Ditambahkan (*Added*)
- **Grup Menu MASTER DATA dengan 4 Halaman Mandiri**:
  - **Akad PSAK 109** (`/masters/fund-types`)
  - **Campaign / Program** (`/masters/campaigns`, dilengkapi pencarian & filter akad)
  - **Rekening Bank** (`/masters/bank-accounts`)
  - **Metode Pembayaran** (`/masters/payment-channels`)
- **CRUD Lengkap Master Data**: Tombol Tambah, Edit, dan toggle Aktif/Nonaktif beserta endpoint `PUT` di backend untuk keempat master data tersebut.

---

## [1.2.3] — 2026-12-17
### Diubah (*Changed*)
- **Struktur Grup Menu Sidebar**: Grup `SDM, Counter & Akses` dipecah menjadi 3 grup mandiri agar lebih rapi dan siap pengembangan ke depan:
  - **SDM**: Data Karyawan
  - **CABANG**: Cabang & Counter
  - **USER**: User & Mutasi Counter

---

## [1.2.2] — 2026-12-17
### Ditambahkan (*Added*)
- **Halaman Pengaturan Role (`/roles`) di Grup Menu SISTEM**: Halaman khusus pengelolaan Role & RBAC (tambah Role baru, ubah `scopeLevel`, dan checklist izin terkelompok per modul).

### Diubah (*Changed*)
- Menu **User & Mutasi Counter** dipisahkan dari pengaturan Role sehingga lebih fokus pada akun login, masa aktif, dan rotasi Counter petugas.

---

## [1.2.1] — 2026-12-17
### Ditambahkan (*Added*)
- **Checklist Unlimited Login (Khusus Karyawan Tetap)**: Opsi centang di form Buat/Edit User dengan validasi ketat di backend & frontend (hanya bisa diaktifkan untuk user yang tertaut ke Karyawan Tetap berstatus `ACTIVE`).

### Diubah (*Changed*)
- Untuk user yang tidak mencentang Unlimited Login (petugas kontrak / non-karyawan tetap), kolom **Aktif Sampai Tanggal** kini wajib diisi. Badge `Unlimited (Karyawan Tetap)` ditampilkan di daftar User.

---

## [1.2.0] — 2026-12-17
### Ditambahkan (*Added*)
- **Masa Aktif Login User (`activeFrom` – `activeUntil`)**: Pembatasan login antar tanggal untuk petugas lapangan kontrak (1–3 bulan). Jika tanggal hari ini di luar rentang aktif, login dan akses API otomatis ditolak dengan pesan jelas.
- **Mutasi Counter & Riwayat Penempatan di User (`user_placements`)**: Memindahkan rotasi Counter & Cabang dari Karyawan ke User, termasuk dukungan petugas kontrak tanpa data karyawan tetap, opsi perpanjangan tanggal akhir saat mutasi, serta tetap menjaga snapshot lokasi transaksi lama tidak berubah.
- **Edit Profil Karyawan**: Tombol Edit pada halaman **Data Karyawan (HR)**.

### Diubah (*Changed*)
- **Halaman Data Karyawan (HR)**: Fokus murni pada profil SDM/kepegawaian (tanpa mutasi counter); mutasi counter & masa aktif dipusatkan di menu **User, Mutasi & Role**.

---

## [1.1.0] — 2026-12-17
### Ditambahkan (*Added*)
- **Penomoran Kode Donatur `YYYY000001`**: Generator atomik per tahun (`donor_code_sequences` dengan `FOR UPDATE`) sehingga nomor urut otomatis dimulai dari `000001` tiap tahun baru (contoh: `2027000001`) dan aman dari duplikasi untuk input manual, konversi prospek, maupun impor massal.
- **Impor CSV Donatur Massal**: Endpoint `POST /api/donors/import-csv` dan modal **Impor CSV** di halaman Data Donatur (mendukung upload file `.csv` atau tempel teks, filter duplikat HP, dan laporan rentang kode donatur yang terbuat).
- **Aksi Cepat di Data Donatur**: Tombol **Donasi** (membuka form donasi multi-akad dengan donatur terpilih otomatis + opsi cetak BSZ PDF) dan tombol **Edit** (ubah profil lengkap donatur) pada setiap baris tabel donatur.
- **Sistem Versioning & Catatan Rilis**: File `version.json`, `CHANGELOG.md`, endpoint `GET /api/version`, serta badge versi di sidebar yang menampilkan riwayat pembaruan.

### Diubah (*Changed*)
- **Navigasi Sidebar**: Menu **Prospek & Follow-up** dipindahkan ke grup menu tersendiri **DATA PROSPEK**.

---

## [1.0.0] — 2026-12-17
### Ditambahkan (*Added*)
- **Fondasi Backend & Database MySQL 8.0**: Express + TypeScript + Prisma ORM (`db_lazismu_v2`) dan ekspor DDL standalone (`backend/sql/ddl_phase1_mysql.sql`).
- **Migrasi Data ETL (SQL Server → MySQL)**: Migrasi penuh `db_lazismu` → `db_lazismu_v2` dengan rekonsiliasi 100% cocok (77.604 prospek, 23.116 donatur, 9.753 donasi senilai Rp 31.544.543.791,73 dengan selisih Rp 0,00, 30.062 log interaksi).
- **Fondasi HR-Ready & Counter Snapshot**: Pemisahan `employees` vs `users`, RBAC granular (6 role, 25 permission), master `counters` siap koordinat GPS/radius (untuk Fase 2 Absensi), riwayat mutasi `employee_placements`, dan snapshot `branchId` & `counterId` permanen di transaksi.
- **Penghimpunan & CRM**: Dashboard Eksekutif, Data Prospek + 1-klik Konversi, Data Donatur + Profil 360°, Input Donasi Multi-Akad + E-Kwitansi / BSZ PDF.
- **Keuangan & Rekonsiliasi Bank**: Buku Mutasi Bank (`bank_mutations`) terpisah dari donasi + jembatan alokasi Many-to-Many (`donation_mutation_allocations`), impor CSV mutasi, 1-klik penetapan **Hamba Allah (Anonim)** + fitur **Klaim Donasi Anonim**, dan Batch Setoran Tunai Kasir (`cash_deposits`).
- **Audit Log**: Pencatatan otomatis aktivitas login, CRUD, mutasi counter, rekonsiliasi bank, dan klaim donasi anonim.
