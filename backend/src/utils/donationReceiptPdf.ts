import fs from 'fs';
import path from 'path';
import PDFDocument from 'pdfkit';
import { DonationStatus } from '@prisma/client';
import { prisma } from '../config/prisma';

export interface GeneratedReceiptResult {
  buffer: Buffer;
  filename: string;
  receiptNumber: string;
  donationDateFormatted: string;
  donorName: string;
  donorCode: string;
  donorEmail: string | null;
  itemsSummary: string;
  totalAmount: number;
  terbilang: string;
  organizationName: string;
}

function fmtDmyReceipt(d: Date): string {
  const dd = String(d.getDate()).padStart(2, '0');
  const mm = String(d.getMonth() + 1).padStart(2, '0');
  const yyyy = d.getFullYear();
  return `${dd}/${mm}/${yyyy}`;
}

function fmtAccountingReceipt(num: number): string {
  return new Intl.NumberFormat('id-ID', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(num);
}

function terbilangInt(n: number): string {
  const satuan = ['', 'Satu', 'Dua', 'Tiga', 'Empat', 'Lima', 'Enam', 'Tujuh', 'Delapan', 'Sembilan', 'Sepuluh', 'Sebelas'];
  if (n < 12) return satuan[n];
  if (n < 20) return `${terbilangInt(n - 10)} Belas`;
  if (n < 100) return `${terbilangInt(Math.floor(n / 10))} Puluh${n % 10 ? ` ${terbilangInt(n % 10)}` : ''}`;
  if (n < 200) return `Seratus${n - 100 ? ` ${terbilangInt(n - 100)}` : ''}`;
  if (n < 1000) return `${terbilangInt(Math.floor(n / 100))} Ratus${n % 100 ? ` ${terbilangInt(n % 100)}` : ''}`;
  if (n < 2000) return `Seribu${n - 1000 ? ` ${terbilangInt(n - 1000)}` : ''}`;
  if (n < 1_000_000) return `${terbilangInt(Math.floor(n / 1000))} Ribu${n % 1000 ? ` ${terbilangInt(n % 1000)}` : ''}`;
  if (n < 1_000_000_000) return `${terbilangInt(Math.floor(n / 1_000_000))} Juta${n % 1_000_000 ? ` ${terbilangInt(n % 1_000_000)}` : ''}`;
  if (n < 1_000_000_000_000) return `${terbilangInt(Math.floor(n / 1_000_000_000))} Miliar${n % 1_000_000_000 ? ` ${terbilangInt(n % 1_000_000_000)}` : ''}`;
  return `${terbilangInt(Math.floor(n / 1_000_000_000_000))} Triliun${n % 1_000_000_000_000 ? ` ${terbilangInt(n % 1_000_000_000_000)}` : ''}`;
}

export function terbilangRupiah(amount: number): string {
  const abs = Math.abs(amount);
  const whole = Math.floor(abs);
  const cents = Math.round((abs - whole) * 100);
  const wholeText = whole === 0 ? 'Nol' : terbilangInt(whole);
  if (cents > 0) {
    return `${wholeText} Koma ${terbilangInt(cents)} Rupiah`;
  }
  return `${wholeText} Rupiah`;
}

function resolveUploadPath(urlPath: string | null | undefined): string | null {
  if (!urlPath) return null;
  const abs = path.resolve(__dirname, '../..', urlPath.replace(/^\//, ''));
  return fs.existsSync(abs) ? abs : null;
}

export async function generateDonationReceiptPdf(donationId: number): Promise<GeneratedReceiptResult> {
  const [org, donation] = await Promise.all([
    prisma.organizationSetting.findUnique({ where: { id: 1 } }),
    prisma.donation.findUniqueOrThrow({
      where: { id: donationId },
      include: {
        branch: true,
        counter: true,
        fundraiser: { include: { user: true } },
        createdBy: { include: { employee: true } },
        donor: true,
        paymentChannel: true,
        bankAccount: true,
        items: { include: { fundType: true, campaign: true } },
      },
    }),
  ]);

  if (donation.status === DonationStatus.VOID) {
    throw new Error('Kuitansi tidak dapat dicetak atau dikirim untuk transaksi berstatus VOID');
  }

  const totalNum = Number(donation.totalAmount);
  const terbilangText = terbilangRupiah(totalNum);
  const donorName = donation.isAnonymous ? 'Hamba Allah (Anonim)' : donation.donor?.name || '-';
  const donorCode = donation.isAnonymous ? '-' : donation.donor?.donorCode || '-';
  const itemsSummary = donation.items
    .map((it) => `${it.campaign ? `${it.fundType.name} — ${it.campaign.name}` : it.fundType.name}: Rp ${fmtAccountingReceipt(Number(it.amount))}`)
    .join('\n');

  const buffer = await new Promise<Buffer>((resolve, reject) => {
    const doc = new PDFDocument({ size: 'A5', layout: 'landscape', margin: 20 });
    const chunks: Buffer[] = [];
    doc.on('data', (c: Buffer) => chunks.push(c));
    doc.on('end', () => resolve(Buffer.concat(chunks)));
    doc.on('error', reject);

    const ORANGE = '#EA580C';
    const ORANGE_DARK = '#9A3412';
    const ORANGE_SOFT = '#FFF7ED';
    const ORANGE_BORDER = '#FDBA74';

    const PAGE_W = 595.28;
    const LEFT_X = 20;
    const LEFT_W = 178;
    const DIV_X = 205;
    const RIGHT_X = 214;
    const RIGHT_W = 361;

    // === OPSI C (HYBRID) RESOLVE TANDA TANGAN PENERIMA ===
    const inputUserName =
      donation.createdBy?.fullName ||
      donation.createdBy?.employee?.fullName ||
      donation.fundraiser?.fullName ||
      donation.createdBy?.username ||
      '';

    const createdBySig = resolveUploadPath(donation.createdBy?.signatureUrl);
    const fundraiserUserSig = resolveUploadPath(donation.fundraiser?.user?.signatureUrl);
    const branchSig = resolveUploadPath(donation.branch.signatureUrl);

    let receiverSigPath: string | null = null;
    let receiverName = inputUserName || donation.branch.headName || donation.branch.name;
    let receiverSubtitle = '';

    if (createdBySig) {
      receiverSigPath = createdBySig;
      receiverName =
        donation.createdBy?.fullName ||
        donation.createdBy?.employee?.fullName ||
        donation.createdBy?.username ||
        receiverName;
    } else if (fundraiserUserSig) {
      receiverSigPath = fundraiserUserSig;
      receiverName = donation.fundraiser?.fullName || receiverName;
    } else if (branchSig) {
      receiverSigPath = branchSig;
      receiverName = donation.branch.headName || inputUserName || donation.branch.name;
      receiverSubtitle = donation.branch.headTitle || 'Pimpinan Cabang';
    }

    const drawLeftSidebar = () => {
      doc.rect(0, 0, PAGE_W, 4).fill(ORANGE);
      doc.moveTo(DIV_X, 16).lineTo(DIV_X, 398).strokeColor(ORANGE_BORDER).lineWidth(0.9).stroke();

      let curY = 16;
      const logoPath = resolveUploadPath(org?.logoUrl);
      if (logoPath) {
        try {
          doc.image(logoPath, LEFT_X + 24, curY, { fit: [130, 50], align: 'center', valign: 'center' });
          curY = 72;
        } catch {
          doc.font('Helvetica-Bold').fontSize(16).fillColor(ORANGE).text(org?.organizationName || 'LAZISMU', LEFT_X, curY + 12, {
            width: LEFT_W,
            align: 'center',
          });
          curY = 58;
        }
      } else {
        doc.font('Helvetica-Bold').fontSize(16).fillColor(ORANGE).text(org?.organizationName || 'LAZISMU', LEFT_X, curY + 8, {
          width: LEFT_W,
          align: 'center',
        });
        doc.font('Helvetica').fontSize(8).fillColor('#64748B').text(org?.tagline || 'Memberi Untuk Negeri', LEFT_X, curY + 28, {
          width: LEFT_W,
          align: 'center',
        });
        curY = 56;
      }

      doc.moveTo(LEFT_X + 8, curY).lineTo(LEFT_X + LEFT_W - 8, curY).strokeColor(ORANGE_BORDER).lineWidth(0.7).stroke();
      curY += 6;

      const legalDecree =
        org?.legalDecree?.trim() || 'Lembaga Zakat Nasional\nSK. Menteri Agama RI\nNo.90 Tahun 2022';
      doc.font('Helvetica-Bold').fontSize(8.5).fillColor(ORANGE_DARK).text(legalDecree, LEFT_X + 4, curY, {
        width: LEFT_W - 8,
        align: 'center',
        lineGap: 1.5,
      });
      curY = doc.y + 6;

      doc.moveTo(LEFT_X + 8, curY).lineTo(LEFT_X + LEFT_W - 8, curY).strokeColor(ORANGE_BORDER).lineWidth(0.7).stroke();
      curY += 6;

      const officeAddr = donation.branch.address || org?.address || donation.branch.name;
      const officePhone = donation.branch.phone || org?.phone || '';
      const officeEmail = donation.branch.email || org?.email || '';
      const officeWeb = org?.website || '';

      const contactLines = [
        officeAddr,
        officePhone ? `Tlp. ${officePhone}` : '',
        officeEmail ? `Email: ${officeEmail}` : '',
        officeWeb,
      ].filter(Boolean);

      doc.font('Helvetica').fontSize(7.3).fillColor('#334155').text(contactLines.join('\n'), LEFT_X + 4, curY, {
        width: LEFT_W - 8,
        align: 'center',
        lineGap: 1.2,
      });

      const legalBoxY = 232;
      const legalBoxH = 166;
      doc.rect(LEFT_X, legalBoxY, LEFT_W, legalBoxH).fill(ORANGE_SOFT);
      doc.rect(LEFT_X, legalBoxY, LEFT_W, legalBoxH).strokeColor(ORANGE_BORDER).lineWidth(0.7).stroke();
      doc.moveTo(LEFT_X, legalBoxY).lineTo(LEFT_X + LEFT_W, legalBoxY).strokeColor(ORANGE).lineWidth(1.5).stroke();

      const defaultDisclaimer = [
        'Dengan ini saya menyatakan bahwa besaran zakat yang tertuang dalam kuitansi ini telah dihitung berdasarkan nishab dan haul dan disetorkan sesuai dengan ketentuan syariat Islam yang berlaku.',
        'Bukti pembayaran ini dapat digunakan sebagai lampiran SPT Tahunan Pajak Penghasilan Kena Pajak (PKP), sesuai Keputusan DIREKTUR JENDERAL PAJAK NO. PER-11/PJ/2018.',
        'LAZISMU tidak menerima segala bentuk dana yang bersumber dari kejahatan. UNDANG-UNDANG REPUBLIK INDONESIA NOMOR 8 TAHUN 2010 TENTANG PENCEGAHAN DAN PEMBERANTASAN TINDAK PIDANA PENCUCIAN UANG.',
      ].join('\n\n');

      const rawDisclaimer = org?.receiptDisclaimerText?.trim() || defaultDisclaimer;
      const paragraphs = rawDisclaimer
        .split(/\r?\n\s*\r?\n/)
        .map((p) => p.trim())
        .filter(Boolean);

      // Sesuaikan ukuran font otomatis agar semua paragraf muat rapi di kotak kiri bawah (tinggi 166pt)
      const boxInnerW = LEFT_W - 12;
      const maxInnerH = legalBoxH - 14;
      let discFontSize = 6.6;
      let discGap = 8;
      for (const candidate of [
        { fs: 6.6, gap: 8 },
        { fs: 6.2, gap: 6 },
        { fs: 5.8, gap: 5 },
        { fs: 5.4, gap: 4 },
      ]) {
        doc.font('Helvetica').fontSize(candidate.fs);
        const totalH = paragraphs.reduce(
          (sum, p, idx) => sum + doc.heightOfString(p, { width: boxInnerW, lineGap: 1.1 }) + (idx > 0 ? candidate.gap : 0),
          0
        );
        discFontSize = candidate.fs;
        discGap = candidate.gap;
        if (totalH <= maxInnerH) break;
      }

      doc.font('Helvetica').fontSize(discFontSize).fillColor('#1E293B');
      let discY = legalBoxY + 7;
      for (let i = 0; i < paragraphs.length; i++) {
        if (discY > legalBoxY + legalBoxH - 10) break;
        doc.text(paragraphs[i], LEFT_X + 6, discY, {
          width: boxInnerW,
          align: 'center',
          lineGap: 1.1,
        });
        discY = doc.y + discGap;
      }
    };

    const drawRightHeader = (isContinuation = false) => {
      doc.font('Helvetica-Bold').fontSize(20).fillColor(ORANGE).text(isContinuation ? 'KUITANSI (Lanjutan)' : 'KUITANSI', RIGHT_X, 14, {
        width: RIGHT_W,
        align: 'right',
      });

      doc.font('Helvetica').fontSize(8.5).fillColor('#475569').text('Nomor : ', RIGHT_X, 41, { continued: true });
      doc.font('Helvetica-Bold').fillColor('#0F172A').text(donation.receiptNumber);

      doc.font('Helvetica').fontSize(8.5).fillColor('#334155').text(`Tanggal ${fmtDmyReceipt(donation.donationDate)}`, RIGHT_X, 41, {
        width: RIGHT_W,
        align: 'right',
      });

      doc.moveTo(RIGHT_X, 55).lineTo(RIGHT_X + RIGHT_W, 55).strokeColor(ORANGE).lineWidth(1.2).stroke();
    };

    drawLeftSidebar();
    drawRightHeader(false);

    doc.font('Helvetica-Oblique').fontSize(8.5).fillColor(ORANGE_DARK).text('Bismillahirrahmanirrahim :', RIGHT_X, 60, {
      width: RIGHT_W,
      align: 'center',
    });
    doc.font('Helvetica').fontSize(8.3).fillColor('#1E293B').text('Dengan ini, saya :', RIGHT_X, 72);

    const donorAddrParts = donation.isAnonymous
      ? []
      : [donation.donor?.homeAddress, donation.donor?.homeCity, donation.donor?.homeProvince].filter(Boolean);
    const donorAddress = donorAddrParts.join(', ') || '-';
    const donorEmail = donation.isAnonymous ? '-' : donation.donor?.email || '-';
    const donorPhone = donation.isAnonymous ? '-' : donation.donor?.phone || '-';
    const donorNpwz = donation.isAnonymous ? '-' : donation.donor?.npwz || '-';
    const donorNpwp = donation.isAnonymous ? '-' : donation.donor?.npwp || '-';

    const idFields: Array<{ label: string; value: string; bold?: boolean }> = [
      { label: 'ID', value: donorCode },
      { label: 'Nama', value: donorName, bold: true },
      { label: 'Alamat', value: donorAddress },
      { label: 'Email', value: donorEmail },
      { label: 'HP', value: donorPhone },
      { label: 'NPWZ', value: donorNpwz },
      { label: 'NPWP', value: donorNpwp },
    ];

    let curY = 85;
    const labelX = RIGHT_X + 6;
    const labelW = 42;
    const colonX = labelX + labelW + 2;
    const valX = colonX + 7;
    const valW = RIGHT_X + RIGHT_W - valX;

    for (const f of idFields) {
      doc.font('Helvetica').fontSize(8).fillColor('#475569').text(f.label, labelX, curY, {
        width: labelW,
        align: 'right',
      });
      doc.text(':', colonX, curY);
      doc.font(f.bold ? 'Helvetica-Bold' : 'Helvetica').fontSize(8).fillColor('#0F172A');
      const valH = doc.heightOfString(f.value, { width: valW });
      doc.text(f.value, valX, curY, { width: valW });
      curY += Math.max(11, Math.ceil(valH) + 2);
    }

    const drawItemsHeader = (startY: number) => {
      doc.rect(RIGHT_X, startY, RIGHT_W, 17).fill(ORANGE_SOFT);
      doc.moveTo(RIGHT_X, startY).lineTo(RIGHT_X + RIGHT_W, startY).strokeColor(ORANGE).lineWidth(0.9).stroke();
      doc.moveTo(RIGHT_X, startY + 17).lineTo(RIGHT_X + RIGHT_W, startY + 17).strokeColor(ORANGE).lineWidth(0.9).stroke();
      doc.font('Helvetica-Bold').fontSize(8.5).fillColor(ORANGE_DARK);
      doc.text('Menunaikan :', RIGHT_X + 4, startY + 4, { width: RIGHT_W - 110 });
      doc.text('Jumlah (Rp) :', RIGHT_X + RIGHT_W - 106, startY + 4, { width: 102, align: 'right' });
      return startY + 21;
    };

    curY = drawItemsHeader(curY + 4);

    for (const it of donation.items) {
      const itemLabel = it.campaign
        ? `${it.fundType.name} — ${it.campaign.name}`
        : it.notes
        ? `${it.fundType.name} (${it.notes})`
        : it.fundType.name;
      const amtText = fmtAccountingReceipt(Number(it.amount));

      doc.font('Helvetica').fontSize(8.5).fillColor('#0F172A');
      const labelH = doc.heightOfString(itemLabel, { width: RIGHT_W - 108 });
      const rowH = Math.max(13, Math.ceil(labelH) + 3);

      if (curY + rowH > 292) {
        doc.addPage({ size: 'A5', layout: 'landscape', margin: 20 });
        drawLeftSidebar();
        drawRightHeader(true);
        curY = drawItemsHeader(64);
        doc.font('Helvetica').fontSize(8.5).fillColor('#0F172A');
      }

      doc.text(itemLabel, RIGHT_X + 4, curY, { width: RIGHT_W - 108 });
      doc.text(amtText, RIGHT_X + RIGHT_W - 104, curY, { width: 100, align: 'right' });
      curY += rowH;
    }

    if (curY > 276) {
      doc.addPage({ size: 'A5', layout: 'landscape', margin: 20 });
      drawLeftSidebar();
      drawRightHeader(true);
      curY = 68;
    }

    curY += 2;
    doc.moveTo(RIGHT_X, curY).lineTo(RIGHT_X + RIGHT_W, curY).strokeColor(ORANGE).lineWidth(1).stroke();
    curY += 4;

    doc.font('Helvetica-Bold').fontSize(9).fillColor('#0F172A').text('Jumlah', RIGHT_X + RIGHT_W - 175, curY, {
      width: 68,
      align: 'right',
    });
    doc.font('Helvetica-Bold').fontSize(9.5).fillColor(ORANGE_DARK).text(fmtAccountingReceipt(totalNum), RIGHT_X + RIGHT_W - 104, curY, {
      width: 100,
      align: 'right',
    });
    curY += 15;

    doc.font('Helvetica-Bold').fontSize(8).fillColor('#475569').text('Terbilang', RIGHT_X + 4, curY, { width: 48 });
    doc.font('Helvetica-Oblique').fontSize(8.2).fillColor('#1E293B').text(terbilangText, RIGHT_X + 54, curY, {
      width: RIGHT_W - 58,
    });
    const afterTerbilangY = doc.y;

    const sigY = Math.max(afterTerbilangY + 8, 294);
    const halfW = (RIGHT_W - 8) / 2;
    const pnrX = RIGHT_X;
    const pnyX = RIGHT_X + halfW + 8;

    doc.font('Helvetica-Bold').fontSize(8.5).fillColor('#0F172A').text('Penerima', pnrX, sigY, {
      width: halfW,
      align: 'center',
    });
    doc.font('Helvetica-Bold').fontSize(8.5).fillColor('#0F172A').text('Penyetor', pnyX, sigY, {
      width: halfW,
      align: 'center',
    });

    if (receiverSigPath) {
      try {
        doc.image(receiverSigPath, pnrX + (halfW - 115) / 2, sigY + 12, {
          fit: [115, 42],
          align: 'center',
          valign: 'center',
        });
      } catch (imgErr) {
        console.error('Failed to render signature image in receipt PDF:', imgErr);
      }
    }

    const nameY = sigY + 57;
    doc.moveTo(pnrX + 18, nameY - 2).lineTo(pnrX + halfW - 18, nameY - 2).strokeColor('#CBD5E1').lineWidth(0.5).stroke();
    doc.moveTo(pnyX + 18, nameY - 2).lineTo(pnyX + halfW - 18, nameY - 2).strokeColor('#CBD5E1').lineWidth(0.5).stroke();

    doc.font('Helvetica-Bold').fontSize(8.3).fillColor('#0F172A').text(receiverName, pnrX + 2, nameY, {
      width: halfW - 4,
      align: 'center',
    });
    if (receiverSubtitle) {
      doc.font('Helvetica').fontSize(6.8).fillColor('#64748B').text(receiverSubtitle, pnrX + 2, doc.y + 1, {
        width: halfW - 4,
        align: 'center',
      });
    }

    doc.font('Helvetica-Bold').fontSize(8.3).fillColor('#0F172A').text(donorName, pnyX + 2, nameY, {
      width: halfW - 4,
      align: 'center',
    });

    const counterLabel = donation.counter?.name || donation.branch.name;
    const footerParts = [
      `Metode: ${donation.paymentChannel.name}`,
      `Lokasi: ${counterLabel}`,
      inputUserName && inputUserName !== receiverName ? `Petugas: ${inputUserName}` : '',
      `Status: ${donation.status}`,
    ].filter(Boolean);
    const footerText = footerParts.join('  •  ');
    let footerFontSize = 6.5;
    doc.font('Helvetica').fontSize(footerFontSize).fillColor('#94A3B8');
    if (doc.widthOfString(footerText) > RIGHT_W) {
      footerFontSize = 5.8;
      doc.fontSize(footerFontSize);
    }
    if (doc.widthOfString(footerText) <= RIGHT_W) {
      doc.text(footerText, RIGHT_X, 390, {
        width: RIGHT_W,
        align: 'right',
        lineBreak: false,
      });
    } else {
      const line1 = footerParts.slice(0, 2).join('  •  ');
      const line2 = footerParts.slice(2).join('  •  ');
      doc.text(line1, RIGHT_X, 383, { width: RIGHT_W, align: 'right', lineBreak: false });
      doc.text(line2, RIGHT_X, 391, { width: RIGHT_W, align: 'right', lineBreak: false });
    }

    doc.end();
  });

  return {
    buffer,
    filename: `Kuitansi-${donation.receiptNumber}.pdf`,
    receiptNumber: donation.receiptNumber,
    donationDateFormatted: fmtDmyReceipt(donation.donationDate),
    donorName,
    donorCode,
    donorEmail: donation.isAnonymous ? null : donation.donor?.email?.trim() || null,
    itemsSummary,
    totalAmount: totalNum,
    terbilang: terbilangText,
    organizationName: org?.organizationName || 'LAZISMU',
  };
}
