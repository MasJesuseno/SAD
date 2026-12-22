import React from 'react';

export function SocialMediaTermsPage() {
  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-slate-900">Syarat & Ketentuan Integrasi Sosmed</h1>
        <p className="text-sm text-slate-500">Baca sebelum mengaktifkan penarikan pesan dari sosial media.</p>
      </div>

      <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
        <h2 className="text-lg font-bold text-slate-900">Syarat & Ketentuan</h2>
        <ul className="mt-3 list-disc space-y-2 pl-5 text-sm text-slate-700">
          <li>Fitur ini hanya boleh digunakan untuk akun sosial media resmi milik organisasi.</li>
          <li>Pengguna wajib memiliki izin dari pimpinan cabang untuk menghubungkan akun.</li>
          <li>Jangan menyimpan password akun sosmed. Gunakan token akses resmi dari platform.</li>
          <li>Pesan yang masuk menjadi data organisasi dan dapat digunakan untuk tindak lanjut donasi.</li>
          <li>Admin bertanggung jawab atas keamanan token dan secret yang disimpan.</li>
          <li>Penyalahgunaan data dapat menyebabkan penonaktifan akun integrasi.</li>
          <li>Integrasi dapat berhenti jika platform mengubah kebijakan atau mencabut izin.</li>
        </ul>
      </section>

      <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
        <h2 className="text-lg font-bold text-slate-900">Persyaratan Teknis</h2>
        <ul className="mt-3 list-disc space-y-2 pl-5 text-sm text-slate-700">
          <li>Akun sosmed harus berupa akun bisnis (business account).</li>
          <li>Token akses harus masih berlaku dan memiliki izin baca pesan.</li>
          <li>Webhook harus dapat diakses dari internet (URL publik).</li>
          <li>Server backend harus aktif dan dapat menerima webhook.</li>
        </ul>
      </section>

      <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
        <h2 className="text-lg font-bold text-slate-900">Langkah Setting dari Sisi Sistem</h2>
        <ol className="mt-3 list-decimal space-y-2 pl-5 text-sm text-slate-700">
          <li>Buka menu <b>SOSMED &gt; Setting Akun SosMed</b>.</li>
          <li>Klik <b>Tambah Akun</b>.</li>
          <li>Pilih platform (Instagram, Facebook, WhatsApp, dll.).</li>
          <li>Pilih cabang yang mengelola akun.</li>
          <li>Isi nama akun, username, dan link akun.</li>
          <li>Masukkan token akses (bukan password) dan webhook secret.</li>
          <li>Set status <b>Aktif</b>.</li>
          <li>Simpan. Akun siap digunakan untuk penarikan pesan.</li>
        </ol>
      </section>

      <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
        <h2 className="text-lg font-bold text-slate-900">Langkah Setting dari Sisi Sosmed</h2>
        <ol className="mt-3 list-decimal space-y-2 pl-5 text-sm text-slate-700">
          <li>Ubah akun menjadi akun bisnis pada platform (IG/FB/WhatsApp).</li>
          <li>Buat aplikasi di developer platform (Meta for Facebook/Instagram).</li>
          <li>Aktifkan izin baca pesan (read messages / messaging).</li>
          <li>Buat token akses dengan izin yang diperlukan.</li>
          <li>Daftarkan webhook URL backend pada platform.</li>
          <li>Verifikasi webhook dengan secret yang sama di sistem.</li>
          <li>Uji kirim pesan ke akun untuk memastikan masuk ke sistem.</li>
        </ol>
      </section>

      <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
        <h2 className="text-lg font-bold text-slate-900">Catatan</h2>
        <p className="mt-2 text-sm text-slate-700">
          Jika token kedaluwarsa, pesan tidak akan masuk. Perbarui token pada menu Setting Akun SosMed.
          Untuk bantuan teknis, hubungi admin sistem.
        </p>
      </section>
    </div>
  );
}