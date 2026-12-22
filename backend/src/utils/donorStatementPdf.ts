import fs from 'fs';
import path from 'path';
import PDFDocument from 'pdfkit';
import { DonationStatus } from '@prisma/client';
import { prisma } from '../config/prisma';

const DEFAULT_PRAYER_TEXT =
  '"Perumpamaan orang-orang yang menafkahkan hartanya di jalan Allah itu seperti sebuah biji yang menumbuhkan tujuh tangkai, dan setiap tangkai itu memiliki 100 biji. Dan Allah melipatgandakan pahala itu bagi siapapun yang dikehendaki-Nya. Dan Allah Maha Luas Karunia-Nya dan Maha Mengetahui."';
const DEFAULT_PRAYER_SOURCE = '( QS. Al Baqarah [2] : 261 )';
const DEFAULT_THANKYOU_TEXT =
  'Jazaakumullah Khairan Katsiran, atas sedekah (zakat, infak, shodaqoh, waqaf) yang diamanahkan kepada lembaga kami.\nMohon konfirmasikan setiap donasi yang Bapak/Ibu tunaikan untuk kelengkapan data kami.';

export interface DonorStatementFilter {
  dateFrom?: string;
  dateTo?: string;
  fundTypeId?: number;
  fundTypeIds?: number[];
  campaignId?: number;
  campaignIds?: number[];
}

export interface GeneratedStatementResult {
  buffer: Buffer;
  filename: string;
  donorCode: string;
  donorName: string;
  periodLabel: string;
  totalAmount: number;
  rowCount: number;
  donationCount: number;
  organizationName: string;
}

function fmtDmy(d: Date): string {
  const dd = String(d.getDate()).padStart(2, '0');
  const mm = String(d.getMonth() + 1).padStart(2, '0');
  const yyyy = d.getFullYear();
  return `${dd}/${mm}/${yyyy}`;
}

export function fmtLongIdDate(d: Date): string {
  const months = [
    'Januari', 'Februari', 'Maret', 'April', 'Mei', 'Juni',
    'Juli', 'Agustus', 'September', 'Oktober', 'November', 'Desember',
  ];
  return `${String(d.getDate()).padStart(2, '0')}-${months[d.getMonth()]}-${d.getFullYear()}`;
}

// Pola Code 39: 9 elemen per karakter (bar, spasi, bar, ...), 'n' = sempit, 'w' = lebar
const CODE39_PATTERNS: Record<string, string> = {
  '0': 'nnnwwnwnn',
  '1': 'wnnwnnnnw',
  '2': 'nnwwnnnnw',
  '3': 'wnwwnnnnn',
  '4': 'nnnwwnnnw',
  '5': 'wnnwwnnnn',
  '6': 'nnwwwnnnn',
  '7': 'nnnwnnwnw',
  '8': 'wnnwnnwnn',
  '9': 'nnwwnnwnn',
  A: 'wnnnnwnnw',
  B: 'nnwnnwnnw',
  C: 'wnwnnwnnn',
  D: 'nnnnwwnnw',
  E: 'wnnnwwnnn',
  F: 'nnwnwwnnn',
  G: 'nnnnnwwnw',
  H: 'wnnnnwwnn',
  I: 'nnwnnwwnn',
  J: 'nnnnwwwnn',
  K: 'wnnnnnnww',
  L: 'nnwnnnnww',
  M: 'wnwnnnnwn',
  N: 'nnnnwnnww',
  O: 'wnnnwnnwn',
  P: 'nnwnwnnwn',
  Q: 'nnnnnnwww',
  R: 'wnnnnnwwn',
  S: 'nnwnnnwwn',
  T: 'nnnnwnwwn',
  U: 'wwnnnnnnw',
  V: 'nwwnnnnnw',
  W: 'wwwnnnnnn',
  X: 'nwnnwnnnw',
  Y: 'wwnnwnnnn',
  Z: 'nwwnwnnnn',
  '-': 'nwnnnnwnw',
  '.': 'wwnnnnwnn',
  ' ': 'nwwnnnwnn',
  $: 'nwnwnwnnn',
  '/': 'nwnwnnnwn',
  '+': 'nwnnnwnwn',
  '%': 'nnnwnwnwn',
  '*': 'nwnnwnwnn',
};

/** Gambar barcode Code 39 (start/stop '*') dan kembalikan lebar totalnya. */
function drawCode39Barcode(
  doc: PDFKit.PDFDocument,
  rawValue: string,
  x: number,
  y: number,
  opts: { height?: number; narrow?: number; wide?: number } = {}
): number {
  const height = opts.height ?? 34;
  const narrow = opts.narrow ?? 1;
  const wide = opts.wide ?? 2.5;
  const value = rawValue.toUpperCase().replace(/\*/g, '');
  const chars = `*${value}*`.split('').filter((c) => CODE39_PATTERNS[c]);
  if (chars.length === 0) return 0;

  let cursor = x;
  for (const ch of chars) {
    const pattern = CODE39_PATTERNS[ch];
    for (let i = 0; i < pattern.length; i++) {
      const w = pattern[i] === 'w' ? wide : narrow;
      if (i % 2 === 0) doc.rect(cursor, y, w, height).fill('#0F172A');
      cursor += w;
    }
    cursor += narrow; // jarak antar karakter
  }
  return cursor - narrow - x;
}

function fmtAccounting(num: number): string {
  return new Intl.NumberFormat('id-ID', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(num);
}

export async function generateDonorStatementPdf(
  donorId: number,
  filters: DonorStatementFilter = {}
): Promise<GeneratedStatementResult> {
  const dateFromStr = (filters.dateFrom || '').trim();
  const dateToStr = (filters.dateTo || '').trim();
  const campaignId = filters.campaignId;
  const campIds: number[] = [];
  if (filters.campaignIds && filters.campaignIds.length > 0) {
    for (const id of filters.campaignIds) {
      if (Number.isFinite(id) && id > 0) campIds.push(id);
    }
  }
  const campSet = campIds.length > 0 ? new Set(campIds) : null;

  const ftIds: number[] = [];
  if (filters.fundTypeIds && filters.fundTypeIds.length > 0) {
    for (const id of filters.fundTypeIds) {
      if (Number.isFinite(id) && id > 0) ftIds.push(id);
    }
  } else if (filters.fundTypeId && Number.isFinite(filters.fundTypeId)) {
    ftIds.push(filters.fundTypeId);
  }
  const ftSet = ftIds.length > 0 ? new Set(ftIds) : null;

  const dateFilter =
    dateFromStr || dateToStr
      ? {
          ...(dateFromStr ? { gte: new Date(`${dateFromStr}T00:00:00.000Z`) } : {}),
          ...(dateToStr ? { lte: new Date(`${dateToStr}T23:59:59.999Z`) } : {}),
        }
      : undefined;

  const activeStatuses = [DonationStatus.NEW, DonationStatus.REQUEST_SETTLE, DonationStatus.SETTLE, DonationStatus.REQUEST_RECLASSIFY];

  const [org, donor, donations] = await Promise.all([
    prisma.organizationSetting.findUnique({ where: { id: 1 } }),
    prisma.donor.findUniqueOrThrow({
      where: { id: donorId },
      include: { branch: true },
    }),
    prisma.donation.findMany({
      where: {
        donorId,
        status: { in: activeStatuses },
        ...(dateFilter ? { donationDate: dateFilter } : {}),
        ...(ftIds.length > 0 || campaignId || campSet
          ? {
              items: {
                some: {
                  ...(ftIds.length > 0 ? { fundTypeId: { in: ftIds } } : {}),
                  ...(campaignId ? { campaignId } : {}),
                  ...(campSet ? { campaignId: { in: campIds } } : {}),
                },
              },
            }
          : {}),
      },
      include: {
        items: { include: { fundType: true, campaign: true } },
      },
      orderBy: [{ donationDate: 'asc' }, { id: 'asc' }],
    }),
  ]);

  const rows: Array<{
    trxDate: Date;
    postDate: Date;
    label: string;
    amount: number;
  }> = [];

  const summary = {
    zakat: 0,
    infaq: 0,
    wakaf: 0,
    qurban: 0,
    fidyahOther: 0,
    grandTotal: 0,
  };

  for (const d of donations) {
    const postDate = d.settledAt ?? d.createdAt;
    for (const it of d.items) {
      if (ftSet && !ftSet.has(it.fundTypeId)) continue;
      if (campaignId && it.campaignId !== campaignId) continue;
      if (campSet && (!it.campaignId || !campSet.has(it.campaignId))) continue;
      const amt = Number(it.amount || 0);
      const label = it.campaign ? `${it.fundType.name} — ${it.campaign.name}` : it.fundType.name;
      rows.push({ trxDate: d.donationDate, postDate, label, amount: amt });

      const cat = (it.fundType.category || '').toUpperCase();
      const code = (it.fundType.code || '').toUpperCase();
      if (cat === 'ZAKAT') summary.zakat += amt;
      else if (cat === 'WAKAF') summary.wakaf += amt;
      else if (cat === 'QURBAN') summary.qurban += amt;
      else if (cat === 'INFAQ' && code !== 'FDY') summary.infaq += amt;
      else summary.fidyahOther += amt;

      summary.grandTotal += amt;
    }
  }

  const today = new Date();
  const periodFromLabel = dateFromStr
    ? fmtLongIdDate(new Date(`${dateFromStr}T00:00:00`))
    : rows[0]
    ? fmtLongIdDate(rows[0].trxDate)
    : fmtLongIdDate(new Date(today.getFullYear(), 0, 1));
  const periodToLabel = dateToStr ? fmtLongIdDate(new Date(`${dateToStr}T00:00:00`)) : fmtLongIdDate(today);

  const buffer = await new Promise<Buffer>((resolve, reject) => {
    const doc = new PDFDocument({ size: 'A4', layout: 'portrait', margin: 36, bufferPages: true });
    const chunks: Buffer[] = [];
    doc.on('data', (c: Buffer) => chunks.push(c));
    doc.on('end', () => resolve(Buffer.concat(chunks)));
    doc.on('error', reject);

    const ORANGE = '#EA580C';
    const ORANGE_DARK = '#9A3412';
    const ORANGE_SOFT = '#FFF7ED';
    const PAGE_LEFT = 36;
    const PAGE_WIDTH = 523;
    const PAGE_RIGHT = PAGE_LEFT + PAGE_WIDTH;

    const prayerText = org?.reportPrayerText?.trim() || DEFAULT_PRAYER_TEXT;
    const prayerSource = org?.reportPrayerSource?.trim() || DEFAULT_PRAYER_SOURCE;
    const thankYouText = org?.reportThankYouText?.trim() || DEFAULT_THANKYOU_TEXT;
    const csPhone = org?.phone || donor.branch?.phone || '-';
    const csFax = org?.fax || '-';
    const csNote =
      org?.reportCsNote?.trim() ||
      `Apabila terdapat kesalahan nama dan alamat, mohon menghubungi Customer Service kami di nomor Telp: ${csPhone}, Fax: ${csFax}`;

    // === HEADER (Page 1) ===
    let logoBottomY = 82;
    if (org?.logoUrl) {
      const logoPath = path.resolve(__dirname, '../..', org.logoUrl.replace(/^\//, ''));
      if (fs.existsSync(logoPath)) {
        try {
          doc.image(logoPath, PAGE_LEFT, 30, { fit: [130, 50] });
          logoBottomY = 84;
        } catch {
          // fallback text
        }
      }
    } else {
      doc.font('Helvetica-Bold').fontSize(18).fillColor(ORANGE).text(org?.organizationName || 'LAZISMU', PAGE_LEFT, 36);
      doc.font('Helvetica').fontSize(8.5).fillColor('#64748B').text(org?.tagline || 'Memberi Untuk Negeri', PAGE_LEFT, 58);
      logoBottomY = 74;
    }

    if (org?.website) {
      doc.font('Helvetica').fontSize(8).fillColor('#475569').text(org.website.replace(/^https?:\/\//, ''), PAGE_LEFT, logoBottomY);
    }

    // Header Kanan: Rahasia / Pribadi + Info Box
    const boxW = 195;
    const boxX = PAGE_RIGHT - boxW;
    doc.rect(boxX + 65, 32, boxW - 65, 17).fill(ORANGE);
    doc.font('Helvetica-Bold').fontSize(8.5).fillColor('#FFFFFF').text('Rahasia / Pribadi', boxX + 65, 36, {
      width: boxW - 65,
      align: 'center',
    });

    const infoRows: Array<[string, string]> = [
      ['No. ID Donatur', donor.donorCode],
      ['NPWZ', donor.npwz || '-'],
      ['Tgl. Cetak', fmtDmy(today)],
    ];
    let infoY = 54;
    for (const [lbl, val] of infoRows) {
      doc.rect(boxX, infoY, 82, 16).fill(ORANGE);
      doc.rect(boxX + 82, infoY, boxW - 82, 16).strokeColor(ORANGE).lineWidth(0.7).stroke();
      doc.font('Helvetica-Bold').fontSize(8).fillColor('#FFFFFF').text(lbl, boxX + 5, infoY + 4, { width: 74 });
      doc.font('Helvetica').fontSize(8).fillColor('#0F172A').text(val, boxX + 87, infoY + 4, { width: boxW - 92 });
      infoY += 18;
    }

    // Alamat Donatur
    const addrY = 104;
    doc.font('Helvetica-Bold').fontSize(9.5).fillColor('#0F172A').text(`Bapak/Ibu/Sdr/i ${donor.name}`, PAGE_LEFT, addrY, {
      width: 310,
    });
    const addrLine = [donor.homeAddress, donor.homeCity, donor.homeProvince].filter(Boolean).join(', ') || '-';
    doc.font('Helvetica').fontSize(8.5).fillColor('#334155').text(addrLine, PAGE_LEFT, doc.y + 2, { width: 310 });

    const bigCodeY = Math.max(doc.y + 12, 148);
    const barcodeHeight = 34;
    const barcodeWidth = drawCode39Barcode(doc, donor.donorCode, PAGE_LEFT, bigCodeY, { height: barcodeHeight });
    doc
      .font('Helvetica')
      .fontSize(9)
      .fillColor('#0F172A')
      .text(donor.donorCode, PAGE_LEFT, bigCodeY + barcodeHeight + 3, {
        width: barcodeWidth || 160,
        align: 'center',
        characterSpacing: 1,
      });

    const csY = bigCodeY + barcodeHeight + 22;
    doc.font('Helvetica').fontSize(8).fillColor('#475569').text(csNote, PAGE_LEFT, csY, { width: 410 });

    // === BLOK DOA / AYAT ===
    const prayerTopY = Math.max(doc.y + 12, 212);
    doc.moveTo(PAGE_LEFT, prayerTopY).lineTo(PAGE_RIGHT, prayerTopY).strokeColor(ORANGE).lineWidth(1.5).stroke();
    doc.moveTo(PAGE_LEFT, prayerTopY + 3).lineTo(PAGE_RIGHT, prayerTopY + 3).strokeColor(ORANGE).lineWidth(0.5).stroke();

    doc.font('Helvetica-Oblique').fontSize(8.5).fillColor('#1E293B').text(prayerText, PAGE_LEFT + 12, prayerTopY + 10, {
      width: PAGE_WIDTH - 24,
      align: 'center',
    });
    if (prayerSource) {
      doc.font('Helvetica-Bold').fontSize(8.5).fillColor(ORANGE_DARK).text(prayerSource, PAGE_LEFT + 12, doc.y + 3, {
        width: PAGE_WIDTH - 24,
        align: 'center',
      });
    }

    const prayerBotY = doc.y + 8;
    doc.moveTo(PAGE_LEFT, prayerBotY).lineTo(PAGE_RIGHT, prayerBotY).strokeColor(ORANGE).lineWidth(0.5).stroke();
    doc.moveTo(PAGE_LEFT, prayerBotY + 3).lineTo(PAGE_RIGHT, prayerBotY + 3).strokeColor(ORANGE).lineWidth(1.5).stroke();

    // === TABEL PERINCIAN DONASI ===
    const colX = [PAGE_LEFT, PAGE_LEFT + 95, PAGE_LEFT + 190, PAGE_LEFT + 405];
    const colW = [95, 95, 215, 118];

    const drawDetailHeader = (startY: number) => {
      doc.font('Helvetica-Bold').fontSize(9).fillColor('#0F172A').text('PERINCIAN DONASI', PAGE_LEFT, startY);
      const hdrY = startY + 14;
      doc.rect(PAGE_LEFT, hdrY, PAGE_WIDTH, 20).fill(ORANGE);
      doc.font('Helvetica-Bold').fontSize(8.5).fillColor('#FFFFFF');
      doc.text('Tgl. Transaksi', colX[0] + 4, hdrY + 6, { width: colW[0] - 8, align: 'center' });
      doc.text('Tgl. Posting', colX[1] + 4, hdrY + 6, { width: colW[1] - 8, align: 'center' });
      doc.text('Jenis Donasi', colX[2] + 6, hdrY + 6, { width: colW[2] - 12, align: 'center' });
      doc.text('Jumlah Donasi (Rp)', colX[3] + 4, hdrY + 6, { width: colW[3] - 10, align: 'right' });
      return hdrY + 20;
    };

    const drawTableFrame = (topY: number, bottomY: number) => {
      doc.rect(PAGE_LEFT, topY, PAGE_WIDTH, bottomY - topY).strokeColor('#CBD5E1').lineWidth(0.7).stroke();
      for (let i = 1; i < colX.length; i++) {
        doc.moveTo(colX[i], topY).lineTo(colX[i], bottomY).strokeColor('#CBD5E1').lineWidth(0.6).stroke();
      }
    };

    let tableBodyStartY = drawDetailHeader(prayerBotY + 12);
    let y = tableBodyStartY + 6;
    const footerReserveY = 585;

    if (rows.length === 0) {
      doc.font('Helvetica-Oblique').fontSize(8.5).fillColor('#64748B').text(
        'Belum ada transaksi donasi pada periode/filter yang dipilih.',
        PAGE_LEFT + 10,
        y + 12,
        { width: PAGE_WIDTH - 20, align: 'center' }
      );
      y += 42;
    } else {
      for (const r of rows) {
        doc.font('Helvetica').fontSize(8.5).fillColor('#0F172A');
        const labelH = doc.heightOfString(r.label, { width: colW[2] - 12 });
        const rowH = Math.max(16, Math.ceil(labelH) + 5);
        if (y + rowH > 745) {
          drawTableFrame(tableBodyStartY, y + 6);
          doc.addPage({ size: 'A4', layout: 'portrait', margin: 36 });
          tableBodyStartY = drawDetailHeader(36);
          y = tableBodyStartY + 6;
          doc.font('Helvetica').fontSize(8.5).fillColor('#0F172A');
        }
        doc.text(fmtDmy(r.trxDate), colX[0] + 4, y, { width: colW[0] - 8, align: 'center' });
        doc.text(fmtDmy(r.postDate), colX[1] + 4, y, { width: colW[1] - 8, align: 'center' });
        doc.text(r.label, colX[2] + 6, y, { width: colW[2] - 12, align: 'left' });
        doc.text(fmtAccounting(r.amount), colX[3] + 4, y, { width: colW[3] - 10, align: 'right' });
        y += rowH;
      }
    }

    if (y > footerReserveY) {
      drawTableFrame(tableBodyStartY, y + 6);
      doc.addPage({ size: 'A4', layout: 'portrait', margin: 36 });
      y = 48;
    } else {
      const boxBottomY = Math.max(y + 14, Math.min(footerReserveY - 12, tableBodyStartY + 250));
      drawTableFrame(tableBodyStartY, boxBottomY);
      y = boxBottomY + 14;
    }

    // === REKAPITULASI SEDEKAH (6 KATEGORI) ===
    doc.font('Helvetica-Bold').fontSize(8.5).fillColor('#0F172A').text(
      `Rekapitulasi sedekah sejak : ${periodFromLabel}`,
      PAGE_LEFT,
      y,
      { continued: true }
    );
    doc.text(`          Sampai Dengan : ${periodToLabel}`);

    const recY = y + 16;
    const buckets: Array<{ title: string; value: number; highlight?: boolean }> = [
      { title: 'Zakat', value: summary.zakat },
      { title: 'Infaq / Shodaqoh', value: summary.infaq },
      { title: 'Waqaf', value: summary.wakaf },
      { title: 'Qurban / Aqiqah', value: summary.qurban },
      { title: 'Fidyah / Lain-lain', value: summary.fidyahOther },
      { title: 'Rekapitulasi Donasi', value: summary.grandTotal, highlight: true },
    ];
    const bWidths = [84, 86, 78, 84, 86, 105];
    let bx = PAGE_LEFT;
    for (let i = 0; i < buckets.length; i++) {
      const b = buckets[i];
      const bw = bWidths[i];
      doc.rect(bx, recY, bw, 18).fill(b.highlight ? ORANGE_DARK : ORANGE);
      doc.rect(bx, recY + 18, bw, 20).fill(b.highlight ? ORANGE_SOFT : '#FFFFFF');
      doc.rect(bx, recY, bw, 38).strokeColor(ORANGE).lineWidth(0.7).stroke();

      doc.font('Helvetica-Bold').fontSize(7.5).fillColor('#FFFFFF').text(b.title, bx + 2, recY + 5, {
        width: bw - 4,
        align: 'center',
      });
      doc
        .font(b.highlight ? 'Helvetica-Bold' : 'Helvetica')
        .fontSize(8)
        .fillColor(b.highlight ? ORANGE_DARK : '#0F172A')
        .text(fmtAccounting(b.value), bx + 3, recY + 24, {
          width: bw - 6,
          align: 'right',
        });
      bx += bw;
    }

    // === UCAPAN TERIMA KASIH ===
    const tyY = recY + 50;
    doc.font('Helvetica').fontSize(8.5).fillColor('#1E293B').text(thankYouText, PAGE_LEFT + 12, tyY, {
      width: PAGE_WIDTH - 24,
      align: 'center',
    });

    // === FOOTER HEAD OFFICE ===
    const officeAddress = org?.address || donor.branch?.address || donor.branch?.name || 'LAZISMU';
    const officePhone = org?.phone || donor.branch?.phone || '-';
    const officeEmail = org?.email || donor.branch?.email || '-';
    const officeWeb = org?.website || '';

    doc.font('Helvetica').fontSize(8);
    const addrH = doc.heightOfString(officeAddress, { width: PAGE_WIDTH - 124 });
    const hoH = Math.max(54, Math.ceil(addrH) + 36);
    const hoY = Math.max(doc.y + 16, 784 - hoH);
    doc.rect(PAGE_LEFT, hoY, 108, hoH).fill(ORANGE);
    doc.rect(PAGE_LEFT + 108, hoY, PAGE_WIDTH - 108, hoH).strokeColor(ORANGE).lineWidth(0.9).stroke();
    doc.font('Helvetica-Bold').fontSize(9.5).fillColor('#FFFFFF').text('HEAD OFFICE', PAGE_LEFT, hoY + (hoH - 11) / 2, {
      width: 108,
      align: 'center',
    });

    doc.font('Helvetica').fontSize(8).fillColor('#1E293B');
    doc.text(officeAddress, PAGE_LEFT + 116, hoY + 7, { width: PAGE_WIDTH - 124 });
    const phoneY = doc.y + 3;
    doc.text(`Telp: ${officePhone}${org?.fax ? `  |  Fax: ${org.fax}` : ''}`, PAGE_LEFT + 116, phoneY, {
      width: PAGE_WIDTH - 124,
    });
    doc.text(
      `Email: ${officeEmail}${officeWeb ? `  |  Web: ${officeWeb}` : ''}`,
      PAGE_LEFT + 116,
      doc.y + 2,
      { width: PAGE_WIDTH - 124 }
    );

    // === PAGE NUMBERS ===
    const range = doc.bufferedPageRange();
    for (let i = 0; i < range.count; i++) {
      doc.switchToPage(range.start + i);
      doc
        .font('Helvetica')
        .fontSize(7.5)
        .fillColor('#64748B')
        .text(`Page ${i + 1} of ${range.count}`, PAGE_RIGHT - 75, i === 0 ? 196 : 20, {
          width: 75,
          align: 'right',
        });
    }

    doc.end();
  });

  return {
    buffer,
    filename: `Laporan-Donasi-${donor.donorCode}.pdf`,
    donorCode: donor.donorCode,
    donorName: donor.name,
    periodLabel: `${periodFromLabel} s/d ${periodToLabel}`,
    totalAmount: summary.grandTotal,
    rowCount: rows.length,
    donationCount: donations.length,
    organizationName: org?.organizationName || 'LAZISMU',
  };
}
