import fs from 'fs';
import path from 'path';

/**
 * Pastikan folder upload ada dan dapat ditulis oleh proses Node.
 * Jika folder sudah ada tapi tidak dapat ditulis (mis. milik root),
 * fungsi ini mencatat peringatan agar admin server bisa memperbaiki permission.
 */
export function ensureUploadDir(dir: string): void {
  try {
    fs.mkdirSync(dir, { recursive: true, mode: 0o777 });
  } catch {
    // folder mungkin sudah ada; lanjutkan
  }
  try {
    fs.chmodSync(dir, 0o777);
  } catch {
    // bukan pemilik folder; abaikan
  }
  // uji tulis
  const probe = path.join(dir, `.write-test-${process.pid}`);
  try {
    fs.writeFileSync(probe, '');
    fs.unlinkSync(probe);
  } catch (err) {
    console.error(
      `[UPLOADS] Folder tidak dapat ditulis: ${dir}. Perbaiki permission (chown/chmod) pada server. Detail:`,
      err instanceof Error ? err.message : err
    );
  }
}

export function isWritableDir(dir: string): boolean {
  const probe = path.join(dir, `.write-test-${process.pid}`);
  try {
    fs.writeFileSync(probe, '');
    fs.unlinkSync(probe);
    return true;
  } catch {
    return false;
  }
}
