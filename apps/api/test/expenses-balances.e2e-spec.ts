import { EventStatus, SettlementMethod, SettlementStatus } from '@prisma/client';
import request from 'supertest';
import {
  createAuthedUser,
  createTestApp,
  TestAppContext,
  truncateDatabase,
  VALID_PNG_BUFFER,
} from './test-app.helper';

describe('Phase 5 E2E — Expenses, Splitting, Receipts & Balances', () => {
  let ctx: TestAppContext;

  beforeAll(async () => {
    ctx = await createTestApp();
  });

  beforeEach(async () => {
    await truncateDatabase(ctx.prisma);
  });

  afterAll(async () => {
    await ctx.close();
  });

  async function setupGroupAndEvent() {
    const andi = await createAuthedUser(ctx.app, {
      name: 'Andi',
      username: 'andi',
      email: 'andi@example.com',
    });
    const abdul = await createAuthedUser(ctx.app, {
      name: 'Abdul',
      username: 'abdul',
      email: 'abdul@example.com',
    });
    const budi = await createAuthedUser(ctx.app, {
      name: 'Budi',
      username: 'budi',
      email: 'budi@example.com',
    });
    const outsider = await createAuthedUser(ctx.app, {
      name: 'Outsider',
      username: 'outsider',
      email: 'outsider@example.com',
    });

    const gRes = await andi.agent.post('/groups').send({ name: 'Anak Kos' });
    const groupId = gRes.body.group.id;
    await andi.agent
      .post(`/groups/${groupId}/members`)
      .send({ identifier: 'abdul' });
    await andi.agent
      .post(`/groups/${groupId}/members`)
      .send({ identifier: 'budi' });

    const evRes = await andi.agent.post(`/groups/${groupId}/events`).send({
      title: 'Nongkrong Weekend',
      eventDate: '2026-12-20T12:00:00.000Z',
    });
    const eventId = evRes.body.event.id;

    return { andi, abdul, budi, outsider, groupId, eventId };
  }

  it('creates EQUAL and ITEMIZED expenses (with multipart receipt), enforces sum(shares)===totalAmount, and protects receipt streaming', async () => {
    const { andi, abdul, budi, outsider, eventId } = await setupGroupAndEvent();

    // 1. EQUAL expense via multipart with valid PNG receipt
    const equalRes = await andi.agent
      .post(`/events/${eventId}/expenses`)
      .field('title', 'Ayam Penyet')
      .field('category', 'FOOD')
      .field('paidById', andi.user.id)
      .field('splitType', 'EQUAL')
      .field('subtotalAmount', '10000')
      .field('taxAndServiceAmount', '0')
      .field('discountAmount', '0')
      .field(
        'participantIds',
        JSON.stringify([andi.user.id, abdul.user.id, budi.user.id]),
      )
      .attach('receipt', VALID_PNG_BUFFER, {
        filename: 'struk.png',
        contentType: 'image/png',
      });

    expect(equalRes.status).toBe(201);
    const exp1 = equalRes.body.expense;
    expect(exp1.totalAmount).toBe(10000);
    expect(exp1.receiptPath).toMatch(/^receipts\/.+\.png$/);
    const sum1 = exp1.shares.reduce(
      (acc: number, s: { amountOwed: number }) => acc + s.amountOwed,
      0,
    );
    expect(sum1).toBe(10000);

    // Protected receipt download: 401 no auth, 403 outsider, 200 member
    const receiptNoAuth = await request(ctx.app.getHttpServer()).get(
      `/files/receipts/${exp1.id}`,
    );
    expect(receiptNoAuth.status).toBe(401);

    const receiptOutsider = await outsider.agent.get(
      `/files/receipts/${exp1.id}`,
    );
    expect(receiptOutsider.status).toBe(403);

    const receiptMember = await abdul.agent.get(`/files/receipts/${exp1.id}`);
    expect(receiptMember.status).toBe(200);
    expect(receiptMember.headers['content-type']).toBe('image/png');

    // 2. ITEMIZED expense with tax & discount via multipart
    const itemizedRes = await abdul.agent
      .post(`/events/${eventId}/expenses`)
      .field('title', 'Kopi & Camilan')
      .field('category', 'SHOPPING')
      .field('paidById', abdul.user.id)
      .field('splitType', 'ITEMIZED')
      .field('taxAndServiceAmount', '3500')
      .field('discountAmount', '1000')
      .field(
        'items',
        JSON.stringify([
          {
            name: 'Kopi Susu',
            quantity: 1,
            price: 15000,
            assignedUserIds: [andi.user.id],
          },
          {
            name: 'Snack Share',
            quantity: 2,
            price: 7500,
            assignedUserIds: [abdul.user.id, budi.user.id],
          },
        ]),
      );

    expect(itemizedRes.status).toBe(201);
    const exp2 = itemizedRes.body.expense;
    expect(exp2.subtotalAmount).toBe(30000);
    expect(exp2.totalAmount).toBe(32500);
    const sum2 = exp2.shares.reduce(
      (acc: number, s: { amountOwed: number }) => acc + s.amountOwed,
      0,
    );
    expect(sum2).toBe(32500);

    // Search, filter & pagination
    const filterRes = await andi.agent.get(
      `/events/${eventId}/expenses?q=kopi&category=SHOPPING&paidById=${abdul.user.id}&page=1&limit=5`,
    );
    expect(filterRes.status).toBe(200);
    expect(filterRes.body.data).toHaveLength(1);
    expect(filterRes.body.data[0].id).toBe(exp2.id);

    // Balances endpoint returns zero-sum nets & transfers
    const balRes = await andi.agent.get(`/events/${eventId}/balances`);
    expect(balRes.status).toBe(200);
    const netSum = balRes.body.balances.reduce(
      (s: number, b: { net: number }) => s + b.net,
      0,
    );
    expect(netSum).toBe(0);
    expect(balRes.body.transfers.length).toBeGreaterThan(0);
  });

  it('validates bad uploads (400/413), non-member participants (400), and RBAC/404s', async () => {
    const { andi, abdul, outsider, eventId } = await setupGroupAndEvent();

    // Non-member cannot create expense -> 403
    const outsiderPost = await outsider.agent
      .post(`/events/${eventId}/expenses`)
      .send({
        title: 'Hack',
        category: 'FOOD',
        paidById: andi.user.id,
        splitType: 'EQUAL',
        subtotalAmount: 10000,
        participantIds: [andi.user.id],
      });
    expect(outsiderPost.status).toBe(403);

    // Non-member in participantIds -> 400
    const badMember = await andi.agent
      .post(`/events/${eventId}/expenses`)
      .send({
        title: 'Makan',
        category: 'FOOD',
        paidById: andi.user.id,
        splitType: 'EQUAL',
        subtotalAmount: 10000,
        participantIds: [andi.user.id, outsider.user.id],
      });
    expect(badMember.status).toBe(400);

    // Spoofed receipt -> 400
    const badReceipt = await andi.agent
      .post(`/events/${eventId}/expenses`)
      .field('title', 'Struk Palsu')
      .field('category', 'FOOD')
      .field('paidById', andi.user.id)
      .field('splitType', 'EQUAL')
      .field('subtotalAmount', '10000')
      .field('participantIds', JSON.stringify([andi.user.id]))
      .attach('receipt', Buffer.from('not-an-image'), {
        filename: 'fake.png',
        contentType: 'image/png',
      });
    expect(badReceipt.status).toBe(400);

    // Oversized receipt >2MB -> 413
    const hugeReceipt = await andi.agent
      .post(`/events/${eventId}/expenses`)
      .field('title', 'Struk Gede')
      .field('category', 'FOOD')
      .field('paidById', andi.user.id)
      .field('splitType', 'EQUAL')
      .field('subtotalAmount', '10000')
      .field('participantIds', JSON.stringify([andi.user.id]))
      .attach('receipt', Buffer.alloc(2 * 1024 * 1024 + 10), {
        filename: 'huge.png',
        contentType: 'image/png',
      });
    expect(hugeReceipt.status).toBe(413);

    // Missing expense -> 404
    const missingExp = await andi.agent.get('/expenses/does-not-exist');
    expect(missingExp.status).toBe(404);

    // Non-owner member cannot edit another member's expense -> 403
    const created = await andi.agent.post(`/events/${eventId}/expenses`).send({
      title: 'Bakso',
      category: 'FOOD',
      paidById: andi.user.id,
      splitType: 'EQUAL',
      subtotalAmount: 20000,
      participantIds: [andi.user.id, abdul.user.id],
    });
    const expId = created.body.expense.id;

    const abdulEdit = await abdul.agent
      .patch(`/expenses/${expId}`)
      .send({ title: 'Diubah Abdul' });
    expect(abdulEdit.status).toBe(403);

    // Creator can edit
    const andiEdit = await andi.agent
      .patch(`/expenses/${expId}`)
      .send({ title: 'Bakso Malang' });
    expect(andiEdit.status).toBe(200);
    expect(andiEdit.body.expense.title).toBe('Bakso Malang');
  });

  it('enforces edit/delete lock on PENDING (409) and CONFIRMED (409) settlements, and re-opens SETTLED events on new expense', async () => {
    const { andi, abdul, eventId } = await setupGroupAndEvent();

    const expRes = await andi.agent.post(`/events/${eventId}/expenses`).send({
      title: 'Nasi Goreng',
      category: 'FOOD',
      paidById: andi.user.id,
      splitType: 'EQUAL',
      subtotalAmount: 20000,
      participantIds: [andi.user.id, abdul.user.id],
    });
    const expId = expRes.body.expense.id;

    // Add a PENDING_CONFIRMATION settlement -> edit/delete must return 409
    const pendingSettlement = await ctx.prisma.settlement.create({
      data: {
        eventId,
        fromUserId: abdul.user.id,
        toUserId: andi.user.id,
        amount: 10000,
        method: SettlementMethod.TRANSFER,
        status: SettlementStatus.PENDING_CONFIRMATION,
        createdById: abdul.user.id,
      },
    });

    const editPending = await andi.agent
      .patch(`/expenses/${expId}`)
      .send({ title: 'Locked Pending' });
    expect(editPending.status).toBe(409);

    const delPending = await andi.agent.delete(`/expenses/${expId}`);
    expect(delPending.status).toBe(409);

    // Confirm settlement & mark event SETTLED -> edit/delete still locked (409)
    await ctx.prisma.settlement.update({
      where: { id: pendingSettlement.id },
      data: { status: SettlementStatus.CONFIRMED, confirmedAt: new Date() },
    });
    await ctx.prisma.event.update({
      where: { id: eventId },
      data: { status: EventStatus.SETTLED },
    });

    const editConfirmed = await andi.agent
      .patch(`/expenses/${expId}`)
      .send({ title: 'Locked Confirmed' });
    expect(editConfirmed.status).toBe(409);

    // Adding a NEW expense to a SETTLED event succeeds and re-opens the event to OPEN
    const newExp = await andi.agent.post(`/events/${eventId}/expenses`).send({
      title: 'Koreksi Parkir',
      category: 'TRANSPORT',
      paidById: andi.user.id,
      splitType: 'EQUAL',
      subtotalAmount: 4000,
      participantIds: [andi.user.id, abdul.user.id],
    });
    expect(newExp.status).toBe(201);

    const eventAfter = await andi.agent.get(`/events/${eventId}`);
    expect(eventAfter.body.event.status).toBe(EventStatus.OPEN);
  });
});
