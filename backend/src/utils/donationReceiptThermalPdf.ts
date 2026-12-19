import PDFDocument from 'pdfkit';
import { DonationStatus } from '@prisma/client';
import { prisma } from '../config/prisma';
import { terbilangRupiah } from './donationReceiptPdf';

const MM = 72 / 25.4;

function fmtDmy(d: Date): string {
  const dd = String(d.getDate()).padStart(2, '0');
  const mm = String(d.getMonth() + 1).padStart(2, '0');
  const yyyy = d.getFullYear();
  const hh = String(d.getHours()).padStart(2, '0');
  const mi = String(d.getMinutes()).padStart(2, '0');
  return `${dd}/${mm}/${yyyy} ${hh}:${mi}`;
}

function fmtAmount(num: number): string {
  return new Intl.NumberFormat('id-ID', { minimumFractionDigits: 0, maximumFractionDigits: 2 }).format(num);
}

export async function generateDonationReceiptThermalPdf(donationId: number, widthMm: 58 | 80): Promise<{ buffer: Buffer; filename: string }> {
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

  const W = widthMm * MM;
  const pad = widthMm === 58 ? 7 : 9;
  const innerW = W - pad * 2;
  const baseFont = widthMm === 58 ? 7 : 7.8;
  const totalNum = Number(donation.totalAmount);
  const donorName = donation.isAnonymous ? 'Hamba Allah (Anonim)' : donation.donor?.name || '-';
  const donorCode = donation.isAnonymous ? '-' : donation.donor?.donorCode || '-';
  const donorPhone = donation.isAnonymous ? '-' : donation.donor?.phone || '-';

  const inputUserName =
    donation.createdBy?.fullName ||
    donation.createdBy?.employee?.fullName ||
    donation.fundraiser?.fullName ||
    donation.createdBy?.username ||
    '';

  // Mode thermal: tidak mencetak gambar tanda tangan (ditandatangani langsung oleh petugas)
  const receiverName = inputUserName || donation.branch.headName || donation.branch.name;

  const orgName = org?.organizationName || 'LAZISMU';
  const orgTagline = org?.tagline || 'Memberi Untuk Negeri';
  const officeAddr = donation.branch.address || org?.address || '';
  const officePhone = donation.branch.phone || org?.phone || '';
  const officeEmail = donation.branch.email || org?.email || '';

  const draw = (doc: PDFKit.PDFDocument): number => {
    let y = pad;
    const gray = '#334155';
    const dark = '#0F172A';
    const line = (dashed = true) => {
      y += 4;
      doc.save();
      if (dashed) doc.dash(2, { space: 2 });
      doc.moveTo(pad, y).lineTo(W - pad, y).strokeColor('#94A3B8').lineWidth(0.6).stroke();
      doc.restore();
      y += 5;
    };
    const text = (str: string, opts: { bold?: boolean; italic?: boolean; size?: number; align?: 'left' | 'center' | 'right'; color?: string; gap?: number } = {}) => {
      const size = opts.size ?? baseFont;
      const font = opts.bold ? 'Helvetica-Bold' : opts.italic ? 'Helvetica-Oblique' : 'Helvetica';
      doc.font(font).fontSize(size).fillColor(opts.color || dark);
      const h = doc.heightOfString(str, { width: innerW, align: opts.align || 'left', lineGap: 0.8 });
      doc.text(str, pad, y, { width: innerW, align: opts.align || 'left', lineGap: 0.8 });
      y += h + (opts.gap ?? 1.5);
    };
    const row = (label: string, value: string, boldValue = false) => {
      doc.font('Helvetica').fontSize(baseFont).fillColor(gray);
      doc.text(`${label}`, pad, y, { width: 52 });
      doc.font(boldValue ? 'Helvetica-Bold' : 'Helvetica').fontSize(baseFont).fillColor(dark);
      const h = doc.heightOfString(value, { width: innerW - 54, lineGap: 0.8 });
      doc.text(value, pad + 54, y, { width: innerW - 54, lineGap: 0.8 });
      y += Math.max(baseFont + 2, h) + 1.2;
    };

    // Header organisasi
    text(orgName, { bold: true, size: baseFont + 3, align: 'center', color: '#EA580C' });
    text(orgTagline, { size: baseFont - 0.8, align: 'center', color: gray });
    if (officeAddr) text(officeAddr, { size: baseFont - 1, align: 'center', color: gray });
    const contact = [officePhone ? `Tlp. ${officePhone}` : '', officeEmail].filter(Boolean).join(' • ');
    if (contact) text(contact, { size: baseFont - 1, align: 'center', color: gray });
    if (org?.legalDecree?.trim()) text(org.legalDecree.replace(/\s*\n\s*/g, ' ').trim(), { size: baseFont - 1.2, align: 'center', color: gray });

    line();
    text('KUITANSI', { bold: true, size: baseFont + 4, align: 'center', color: dark });
    text(`No. ${donation.receiptNumber}`, { size: baseFont, align: 'center', color: dark });
    y += 2;

    row('Tanggal', fmtDmy(donation.donationDate));
    row('Donatur', donorName, true);
    row('ID Donatur', donorCode);
    if (!donation.isAnonymous) row('HP', donorPhone);

    line();
    text('MENUNAIKAN', { bold: true, size: baseFont - 0.5, color: gray });
    y += 1;
    for (const it of donation.items) {
      const label = it.campaign
        ? `${it.fundType.name} — ${it.campaign.name}`
        : it.notes
        ? `${it.fundType.name} (${it.notes})`
        : it.fundType.name;
      text(label, { size: baseFont });
      text(`Rp ${fmtAmount(Number(it.amount))}`, { bold: true, size: baseFont, align: 'right' });
      y += 1;
    }

    line();
    text('TOTAL', { bold: true, size: baseFont, color: gray });
    text(`Rp ${fmtAmount(totalNum)}`, { bold: true, size: baseFont + 4, align: 'right', color: '#EA580C' });
    y += 1;
    text(`Terbilang: ${terbilangRupiah(totalNum)}`, { italic: true, size: baseFont - 0.5, color: dark });

    line();
    row('Metode', donation.paymentChannel.name);
    row('Lokasi', donation.counter?.name || donation.branch.name);
    if (inputUserName) row('Petugas', inputUserName);
    row('Status', donation.status);
    if (donation.proofNumber) row('Ref/Bukti', donation.proofNumber);
    if (donation.notes) row('Catatan', donation.notes);

    line();
    text('Penerima,', { size: baseFont, align: 'center', color: gray });
    // Ruang kosong untuk tanda tangan basah petugas
    y += 34;
    text(receiverName, { bold: true, size: baseFont, align: 'center' });
    y += 2;

    line();
    text('Terima kasih atas donasi Anda.', { italic: true, size: baseFont - 0.8, align: 'center', color: gray });
    text(`Dicetak: ${fmtDmy(new Date())}`, { size: baseFont - 1.2, align: 'center', color: gray });
    y += pad;
    return y;
  };

  // Pass 1: ukur tinggi konten
  const contentHeight = await new Promise<number>((resolve, reject) => {
    const doc = new PDFDocument({ size: [W, 3000], margin: 0 });
    doc.on('data', () => undefined);
    doc.on('error', reject);
    const endY = draw(doc);
    doc.on('end', () => resolve(endY));
    doc.end();
  });

  const pageH = Math.max(120, Math.ceil(contentHeight));

  // Pass 2: render final
  const buffer = await new Promise<Buffer>((resolve, reject) => {
    const doc = new PDFDocument({ size: [W, pageH], margin: 0, autoFirstPage: true });
    const chunks: Buffer[] = [];
    doc.on('data', (c: Buffer) => chunks.push(c));
    doc.on('end', () => resolve(Buffer.concat(chunks)));
    doc.on('error', reject);
    draw(doc);
    doc.end();
  });

  return { buffer, filename: `Kuitansi-Thermal-${donation.receiptNumber}.pdf` };
}
