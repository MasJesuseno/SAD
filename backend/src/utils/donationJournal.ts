import { JournalStatus } from '@prisma/client';
import { prisma } from '../config/prisma';

/**
 * Create the auto-posted accounting journal entry for a donation, if a debit
 * account can be resolved. Idempotent-ish: callers should avoid duplicate calls
 * for the same donation; this helper does not check for an existing entry.
 */
export async function createDonationJournal(donation: any, createdById: number) {
  try {
    // Resolve akun debit (aset) dengan prioritas: rekening bank -> metode pembayaran -> default by grup
    let debitAccount: any = null;
    if (donation.bankAccount?.coaAccount) {
      debitAccount = donation.bankAccount.coaAccount;
    } else if (donation.paymentChannel?.coaAccount) {
      debitAccount = donation.paymentChannel.coaAccount;
    } else {
      const debitCode = donation.paymentChannel?.group === 'CASH' ? '1101' : '1102';
      debitAccount = await prisma.coaAccount.findUnique({ where: { code: debitCode } });
    }
    const paymentLabel = donation.paymentChannel?.name || '-';
    const bankLabel = donation.bankAccount
      ? `${donation.bankAccount.bankName} ${donation.bankAccount.accountNumber}`
      : '';
    const extraInfo = [paymentLabel !== '-' ? `Metode: ${paymentLabel}` : null, bankLabel ? `Rekening: ${bankLabel}` : null]
      .filter(Boolean)
      .join(' | ');
    const lineDesc = extraInfo ? `Donasi ${donation.receiptNumber} (${extraInfo})` : `Donasi ${donation.receiptNumber}`;
    const entryDesc = extraInfo
      ? `Auto jurnal donasi ${donation.receiptNumber} (${extraInfo})`
      : `Auto jurnal donasi ${donation.receiptNumber}`;

    const creditMap = new Map<number, number>();
    for (const it of donation.items || []) {
      let accountId = it.fundType?.coaAccountId ?? null;
      if (!accountId) {
        const cat = it.fundType?.category;
        let code = '4100';
        if (cat === 'ZAKAT') code = '4101';
        else if (cat === 'INFAQ') code = '4102';
        else if (cat === 'WAKAF') code = '4103';
        else if (cat === 'KEMANUSIAAN') code = '4104';
        else if (cat === 'QURBAN') code = '4105';
        else if (cat === 'CSR' || cat === 'NON_HALAL') code = '4106';
        const acc = await prisma.coaAccount.findUnique({ where: { code } });
        accountId = acc?.id ?? null;
      }
      if (accountId) {
        creditMap.set(accountId, (creditMap.get(accountId) || 0) + Number(it.amount));
      }
    }

    if (debitAccount) {
      const lines: any[] = [{ coaAccountId: debitAccount.id, debit: donation.totalAmount, credit: 0, description: lineDesc }];
      for (const [accountId, amt] of creditMap.entries()) {
        lines.push({ coaAccountId: accountId, debit: 0, credit: amt, description: lineDesc });
      }
      await prisma.journalEntry.create({
        data: {
          entryNumber: `JRN-${donation.receiptNumber}`,
          entryDate: donation.donationDate,
          description: entryDesc,
          status: JournalStatus.POSTED,
          sourceType: 'DONATION',
          sourceId: donation.id,
          donationId: donation.id,
          createdById: createdById,
          postedById: createdById,
          postedAt: new Date(),
          lines: { create: lines },
        },
      });
    }
  } catch (e) {
    console.error('Auto-journal failed:', e);
  }
}

/**
 * Ensure a journal entry exists for a donation; create one if missing.
 * Safe to call repeatedly.
 */
export async function ensureDonationJournal(donationId: number, createdById?: number) {
  try {
    const existing = await prisma.journalEntry.findFirst({ where: { donationId } });
    if (existing) return existing;
    const donation = await prisma.donation.findUnique({
      where: { id: donationId },
      include: {
        paymentChannel: { include: { coaAccount: true } },
        bankAccount: { include: { coaAccount: true } },
        items: { include: { fundType: true } },
      },
    });
    if (!donation) return null;
    await createDonationJournal(donation, createdById ?? donation.createdById ?? 1);
    return await prisma.journalEntry.findFirst({ where: { donationId } });
  } catch (e) {
    console.error('ensureDonationJournal failed:', e);
    return null;
  }
}
