import {
  EventStatus,
  ExpenseCategory,
  FriendshipStatus,
  GroupRole,
  PrismaClient,
  SplitType,
  SystemRole,
} from '@prisma/client';
import * as bcrypt from 'bcryptjs';

const prisma = new PrismaClient();

// Fixed IDs make repeated runs strictly idempotent without creating duplicates.
const SEED_IDS = {
  groupAnakKos: 'seed_group_anak_kos',
  eventA: 'seed_event_makan_malam',
  eventB: 'seed_event_ngopi_nugas',
  expenseEqualA: 'seed_expense_warung_penyetan',
  expenseItemizedB: 'seed_expense_kopi_camillan',
  itemKopi: 'seed_item_es_kopi_susu',
  itemNasiGoreng: 'seed_item_nasi_goreng',
  itemTehTarik: 'seed_item_teh_tarik',
  itemKentang: 'seed_item_kentang_goreng',
};

async function upsertFriendship(userAId: string, userBId: string) {
  const existing = await prisma.friendship.findFirst({
    where: {
      OR: [
        { requesterId: userAId, addresseeId: userBId },
        { requesterId: userBId, addresseeId: userAId },
      ],
    },
  });

  if (existing) {
    if (existing.status !== FriendshipStatus.ACCEPTED) {
      await prisma.friendship.update({
        where: { id: existing.id },
        data: { status: FriendshipStatus.ACCEPTED },
      });
    }
    return existing;
  }

  return prisma.friendship.create({
    data: {
      requesterId: userAId,
      addresseeId: userBId,
      status: FriendshipStatus.ACCEPTED,
    },
  });
}

async function main() {
  const passwordHash = await bcrypt.hash('Password123!', 10);

  // 0. Demo Website Admin account (admin@demo.com / @admin / Password123!)
  await prisma.user.upsert({
    where: { email: 'admin@demo.com' },
    update: {
      name: 'Admin BayarenRek!',
      username: 'admin',
      systemRole: SystemRole.ADMIN,
      isSuspended: false,
    },
    create: {
      name: 'Admin BayarenRek!',
      username: 'admin',
      email: 'admin@demo.com',
      passwordHash,
      systemRole: SystemRole.ADMIN,
    },
  });

  // 1. Demo users: Andi, Abdul, Budi (password: Password123!)
  const andi = await prisma.user.upsert({
    where: { email: 'andi@demo.com' },
    update: { name: 'Andi Pratama', username: 'andi' },
    create: {
      name: 'Andi Pratama',
      username: 'andi',
      email: 'andi@demo.com',
      passwordHash,
    },
  });

  const abdul = await prisma.user.upsert({
    where: { email: 'abdul@demo.com' },
    update: { name: 'Abdul Hakim', username: 'abdul' },
    create: {
      name: 'Abdul Hakim',
      username: 'abdul',
      email: 'abdul@demo.com',
      passwordHash,
    },
  });

  const budi = await prisma.user.upsert({
    where: { email: 'budi@demo.com' },
    update: { name: 'Budi Santoso', username: 'budi' },
    create: {
      name: 'Budi Santoso',
      username: 'budi',
      email: 'budi@demo.com',
      passwordHash,
    },
  });

  // 2. Accepted friendships between all three demo users
  await upsertFriendship(andi.id, abdul.id);
  await upsertFriendship(andi.id, budi.id);
  await upsertFriendship(abdul.id, budi.id);

  // 3. Group "Anak Kos"
  const group = await prisma.group.upsert({
    where: { id: SEED_IDS.groupAnakKos },
    update: {
      name: 'Anak Kos',
      description: 'Patungan makan, ngopi, dan kebutuhan kos bareng rek!',
    },
    create: {
      id: SEED_IDS.groupAnakKos,
      name: 'Anak Kos',
      description: 'Patungan makan, ngopi, dan kebutuhan kos bareng rek!',
      createdById: andi.id,
    },
  });

  await prisma.groupMember.upsert({
    where: { groupId_userId: { groupId: group.id, userId: andi.id } },
    update: { role: GroupRole.ADMIN },
    create: { groupId: group.id, userId: andi.id, role: GroupRole.ADMIN },
  });

  await prisma.groupMember.upsert({
    where: { groupId_userId: { groupId: group.id, userId: abdul.id } },
    update: { role: GroupRole.MEMBER },
    create: { groupId: group.id, userId: abdul.id, role: GroupRole.MEMBER },
  });

  await prisma.groupMember.upsert({
    where: { groupId_userId: { groupId: group.id, userId: budi.id } },
    update: { role: GroupRole.MEMBER },
    create: { groupId: group.id, userId: budi.id, role: GroupRole.MEMBER },
  });

  // 4. Event A: Abdul paid Rp30.000 EQUAL split with Andi -> Abdul is owed Rp15.000 by Andi
  const threeDaysAgo = new Date(Date.now() - 3 * 24 * 60 * 60 * 1000);
  const oneDayAgo = new Date(Date.now() - 1 * 24 * 60 * 60 * 1000);

  const eventA = await prisma.event.upsert({
    where: { id: SEED_IDS.eventA },
    update: {
      title: 'Makan Penyetan Cak Slamet',
      description: 'Makan malam bareng habis praktikum PBKK',
      status: EventStatus.OPEN,
    },
    create: {
      id: SEED_IDS.eventA,
      groupId: group.id,
      title: 'Makan Penyetan Cak Slamet',
      description: 'Makan malam bareng habis praktikum PBKK',
      eventDate: threeDaysAgo,
      status: EventStatus.OPEN,
      createdById: abdul.id,
    },
  });

  // 5. Event B: Andi paid Rp39.000 ITEMIZED (with tax Rp3.000) -> Abdul owes Rp13.000 to Andi
  const eventB = await prisma.event.upsert({
    where: { id: SEED_IDS.eventB },
    update: {
      title: 'Ngopi & Nugas Bareng',
      description: 'Patungan kopi dan camilan lembur tugas akhir',
      status: EventStatus.OPEN,
    },
    create: {
      id: SEED_IDS.eventB,
      groupId: group.id,
      title: 'Ngopi & Nugas Bareng',
      description: 'Patungan kopi dan camilan lembur tugas akhir',
      eventDate: oneDayAgo,
      status: EventStatus.OPEN,
      createdById: andi.id,
    },
  });

  // 6. Sample EQUAL expense in Event A (Abdul paid Rp30.000, split between Andi & Abdul)
  await prisma.expense.upsert({
    where: { id: SEED_IDS.expenseEqualA },
    update: {
      subtotalAmount: 30000,
      taxAndServiceAmount: 0,
      discountAmount: 0,
      totalAmount: 30000,
    },
    create: {
      id: SEED_IDS.expenseEqualA,
      eventId: eventA.id,
      paidById: abdul.id,
      createdById: abdul.id,
      title: 'Paket Ayam Penyet + Es Teh',
      category: ExpenseCategory.FOOD,
      splitType: SplitType.EQUAL,
      subtotalAmount: 30000,
      taxAndServiceAmount: 0,
      discountAmount: 0,
      totalAmount: 30000,
      createdAt: threeDaysAgo,
    },
  });

  await prisma.expenseShare.upsert({
    where: {
      expenseId_userId: { expenseId: SEED_IDS.expenseEqualA, userId: andi.id },
    },
    update: { amountOwed: 15000 },
    create: {
      expenseId: SEED_IDS.expenseEqualA,
      userId: andi.id,
      amountOwed: 15000,
    },
  });

  await prisma.expenseShare.upsert({
    where: {
      expenseId_userId: { expenseId: SEED_IDS.expenseEqualA, userId: abdul.id },
    },
    update: { amountOwed: 15000 },
    create: {
      expenseId: SEED_IDS.expenseEqualA,
      userId: abdul.id,
      amountOwed: 15000,
    },
  });

  // 7. Sample ITEMIZED expense in Event B (Andi paid Rp39.000 = Rp36.000 subtotal + Rp3.000 tax)
  // Item subtotals: Abdul Rp12.000, Andi Rp12.000 (8k + 4k), Budi Rp12.000 (8k + 4k).
  // Proportional tax Rp3.000 -> Rp1.000 each -> each owes exactly Rp13.000.
  // Net in Event B: Andi +26.000, Abdul -13.000, Budi -13.000 (Abdul owes Andi Rp13.000!).
  await prisma.expense.upsert({
    where: { id: SEED_IDS.expenseItemizedB },
    update: {
      subtotalAmount: 36000,
      taxAndServiceAmount: 3000,
      discountAmount: 0,
      totalAmount: 39000,
    },
    create: {
      id: SEED_IDS.expenseItemizedB,
      eventId: eventB.id,
      paidById: andi.id,
      createdById: andi.id,
      title: 'Kopi Susu & Camilan Kedai',
      category: ExpenseCategory.FOOD,
      splitType: SplitType.ITEMIZED,
      subtotalAmount: 36000,
      taxAndServiceAmount: 3000,
      discountAmount: 0,
      totalAmount: 39000,
      createdAt: oneDayAgo,
    },
  });

  const seedItems = [
    {
      id: SEED_IDS.itemKopi,
      name: 'Es Kopi Susu Gula Aren',
      quantity: 1,
      price: 12000,
      assignedUserIds: [abdul.id],
    },
    {
      id: SEED_IDS.itemNasiGoreng,
      name: 'Mie Goreng Telor',
      quantity: 1,
      price: 8000,
      assignedUserIds: [andi.id],
    },
    {
      id: SEED_IDS.itemTehTarik,
      name: 'Teh Tarik Dingin',
      quantity: 1,
      price: 8000,
      assignedUserIds: [budi.id],
    },
    {
      id: SEED_IDS.itemKentang,
      name: 'Kentang Goreng Share',
      quantity: 1,
      price: 8000,
      assignedUserIds: [andi.id, budi.id],
    },
  ];

  for (const item of seedItems) {
    await prisma.expenseItem.upsert({
      where: { id: item.id },
      update: {
        name: item.name,
        quantity: item.quantity,
        price: item.price,
        assignedUserIds: item.assignedUserIds,
      },
      create: {
        id: item.id,
        expenseId: SEED_IDS.expenseItemizedB,
        name: item.name,
        quantity: item.quantity,
        price: item.price,
        assignedUserIds: item.assignedUserIds,
      },
    });
  }

  for (const userId of [andi.id, abdul.id, budi.id]) {
    await prisma.expenseShare.upsert({
      where: {
        expenseId_userId: { expenseId: SEED_IDS.expenseItemizedB, userId },
      },
      update: { amountOwed: 13000 },
      create: {
        expenseId: SEED_IDS.expenseItemizedB,
        userId,
        amountOwed: 13000,
      },
    });
  }

  console.log('Seed completed cleanly for BayarenRek!:', {
    users: [andi.email, abdul.email, budi.email],
    group: group.name,
    events: [eventA.title, eventB.title],
  });
}

main()
  .catch((err) => {
    console.error('Seed failed:', err);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
