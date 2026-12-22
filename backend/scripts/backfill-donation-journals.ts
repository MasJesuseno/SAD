import { prisma } from '../src/config/prisma';
import { ensureDonationJournal } from '../src/utils/donationJournal';

async function main() {
  const donations = await prisma.donation.findMany({ select: { id: true, createdById: true } });
  console.log(`Checking ${donations.length} donations...`);
  let created = 0;
  for (const d of donations) {
    const before = await prisma.journalEntry.count({ where: { donationId: d.id } });
    await ensureDonationJournal(d.id, d.createdById ?? 1);
    const after = await prisma.journalEntry.count({ where: { donationId: d.id } });
    if (after > before) created++;
  }
  console.log(`Created ${created} missing journal entries.`);
  await prisma.$disconnect();
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
