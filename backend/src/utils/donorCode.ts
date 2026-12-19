import { Prisma } from '@prisma/client';

type TxClient = Prisma.TransactionClient;

/**
 * Mengalokasikan kode donatur berurutan dengan format YYYY000001 (4 digit tahun + 6 digit urutan).
 * Menggunakan row-level lock (`FOR UPDATE`) pada tabel `donor_code_sequences` sehingga 100% aman
 * untuk input manual bersamaan maupun impor massal ratusan/ribuan donatur sekaligus.
 */
export async function allocateDonorCodes(
  tx: TxClient,
  count = 1,
  referenceDate: Date = new Date()
): Promise<string[]> {
  if (count <= 0) return [];
  const year = referenceDate.getFullYear();

  // Pastikan baris sequence untuk tahun ini ada; bila belum, inisialisasi dari max donorCode tahun tsb
  const existing = await tx.$queryRawUnsafe<Array<{ year: number; lastNumber: number }>>(
    `SELECT year, lastNumber FROM donor_code_sequences WHERE year = ? FOR UPDATE`,
    year
  );

  let currentLast = 0;

  if (existing.length === 0) {
    const pattern = `^${year}[0-9]{6}$`;
    const maxRes = await tx.$queryRawUnsafe<Array<{ maxSeq: number | bigint | null }>>(
      `SELECT MAX(CAST(RIGHT(donorCode, 6) AS UNSIGNED)) AS maxSeq
       FROM donors
       WHERE donorCode REGEXP ?`,
      pattern
    );
    currentLast = Number(maxRes[0]?.maxSeq || 0);

    await tx.$executeRawUnsafe(
      `INSERT INTO donor_code_sequences (year, lastNumber)
       VALUES (?, ?)
       ON DUPLICATE KEY UPDATE lastNumber = GREATEST(lastNumber, VALUES(lastNumber))`,
      year,
      currentLast
    );

    // Lock ulang baris yang baru dibuat untuk keamanan konkurensi penuh
    const locked = await tx.$queryRawUnsafe<Array<{ lastNumber: number }>>(
      `SELECT lastNumber FROM donor_code_sequences WHERE year = ? FOR UPDATE`,
      year
    );
    currentLast = Number(locked[0]?.lastNumber || currentLast);
  } else {
    currentLast = Number(existing[0].lastNumber);
  }

  const nextLast = currentLast + count;
  await tx.$executeRawUnsafe(
    `UPDATE donor_code_sequences SET lastNumber = ? WHERE year = ?`,
    nextLast,
    year
  );

  const codes: string[] = [];
  for (let seq = currentLast + 1; seq <= nextLast; seq++) {
    codes.push(`${year}${String(seq).padStart(6, '0')}`);
  }
  return codes;
}

export async function allocateSingleDonorCode(
  tx: TxClient,
  referenceDate: Date = new Date()
): Promise<string> {
  const [code] = await allocateDonorCodes(tx, 1, referenceDate);
  return code;
}
