import { EventStatus, SettlementMethod, SettlementStatus } from '@prisma/client';
import request from 'supertest';
import {
  createAuthedUser,
  createTestApp,
  TestAppContext,
  truncateDatabase,
  VALID_PNG_BUFFER,
} from './test-app.helper';

describe('Phase 6 E2E — Settlements, /debts, OFFSET & Auto-SETTLED', () => {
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

  async function setupCrossDebtScenario() {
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

    // Event A: Abdul paid Rp30.000 EQUAL (Andi & Abdul) -> Andi owes Abdul Rp15.000
    const evARes = await abdul.agent.post(`/groups/${groupId}/events`).send({
      title: 'Event A Makan',
      eventDate: '2026-12-18T12:00:00.000Z',
    });
    const eventAId = evARes.body.event.id;
    await abdul.agent.post(`/events/${eventAId}/expenses`).send({
      title: 'Penyetan',
      category: 'FOOD',
      paidById: abdul.user.id,
      splitType: 'EQUAL',
      subtotalAmount: 30000,
      participantIds: [andi.user.id, abdul.user.id],
    });

    // Event B: Andi paid Rp26.000 EQUAL (Andi & Abdul) -> Abdul owes Andi Rp13.000
    const evBRes = await andi.agent.post(`/groups/${groupId}/events`).send({
      title: 'Event B Ngopi',
      eventDate: '2026-12-19T12:00:00.000Z',
    });
    const eventBId = evBRes.body.event.id;
    await andi.agent.post(`/events/${eventBId}/expenses`).send({
      title: 'Kopi Susu',
      category: 'FOOD',
      paidById: andi.user.id,
      splitType: 'EQUAL',
      subtotalAmount: 26000,
      participantIds: [andi.user.id, abdul.user.id],
    });

    return { andi, abdul, outsider, groupId, eventAId, eventBId };
  }

  it('completes TRANSFER settlement flow with proof upload, protected streaming, receiver-only confirm, and auto-SETTLED', async () => {
    const { andi, abdul, outsider, eventBId } = await setupCrossDebtScenario();

    // Over-amount transfer (> 13k) rejected with 400
    const overRes = await abdul.agent
      .post(`/events/${eventBId}/settlements`)
      .send({ toUserId: andi.user.id, amount: 14000 });
    expect(overRes.status).toBe(400);

    // Valid transfer of 13k with PNG proof
    const payRes = await abdul.agent
      .post(`/events/${eventBId}/settlements`)
      .field('toUserId', andi.user.id)
      .field('amount', '13000')
      .field('note', 'Sudah transfer QRIS ya rek')
      .attach('proof', VALID_PNG_BUFFER, {
        filename: 'bukti.png',
        contentType: 'image/png',
      });
    expect(payRes.status).toBe(201);
    const settlementId = payRes.body.settlement.id;
    expect(payRes.body.settlement.status).toBe(
      SettlementStatus.PENDING_CONFIRMATION,
    );

    // Protected proof download: 401 unauth, 403 outsider, 200 member
    const proofNoAuth = await request(ctx.app.getHttpServer()).get(
      `/files/proofs/${settlementId}`,
    );
    expect(proofNoAuth.status).toBe(401);

    const proofOutsider = await outsider.agent.get(
      `/files/proofs/${settlementId}`,
    );
    expect(proofOutsider.status).toBe(403);

    const proofMember = await andi.agent.get(`/files/proofs/${settlementId}`);
    expect(proofMember.status).toBe(200);
    expect(proofMember.headers['content-type']).toBe('image/png');

    // Duplicate pending transfer exceeds remaining (0 left) -> 400
    const dupPay = await abdul.agent
      .post(`/events/${eventBId}/settlements`)
      .send({ toUserId: andi.user.id, amount: 1000 });
    expect(dupPay.status).toBe(400);

    // Payer cannot confirm their own transfer -> 403
    const payerConfirm = await abdul.agent.patch(
      `/settlements/${settlementId}/confirm`,
    );
    expect(payerConfirm.status).toBe(403);

    // Receiver Andi confirms -> balances become 0 & Event B auto-transitions to SETTLED!
    const receiverConfirm = await andi.agent.patch(
      `/settlements/${settlementId}/confirm`,
    );
    expect(receiverConfirm.status).toBe(200);
    expect(receiverConfirm.body.settlement.status).toBe(
      SettlementStatus.CONFIRMED,
    );
    expect(receiverConfirm.body.eventStatuses[eventBId]).toBe(
      EventStatus.SETTLED,
    );

    const balAfter = await andi.agent.get(`/events/${eventBId}/balances`);
    expect(balAfter.body.status).toBe(EventStatus.SETTLED);
    expect(balAfter.body.isSettled).toBe(true);
    expect(balAfter.body.transfers).toEqual([]);
  });

  it('supports payer cancel and receiver reject on pending transfer settlements', async () => {
    const { andi, abdul, eventBId } = await setupCrossDebtScenario();

    const s1 = await abdul.agent
      .post(`/events/${eventBId}/settlements`)
      .send({ toUserId: andi.user.id, amount: 5000 });
    const s1Id = s1.body.settlement.id;

    // Receiver cannot cancel payer's settlement -> 403
    const badCancel = await andi.agent.patch(`/settlements/${s1Id}/cancel`);
    expect(badCancel.status).toBe(403);

    // Payer cancels -> 200
    const okCancel = await abdul.agent.patch(`/settlements/${s1Id}/cancel`);
    expect(okCancel.status).toBe(200);

    // Re-submit and have receiver reject
    const s2 = await abdul.agent
      .post(`/events/${eventBId}/settlements`)
      .send({ toUserId: andi.user.id, amount: 5000 });
    const rejRes = await andi.agent.patch(
      `/settlements/${s2.body.settlement.id}/reject`,
    );
    expect(rejRes.status).toBe(200);
    expect(rejRes.body.settlement.status).toBe(SettlementStatus.REJECTED);
  });

  it('handles /debts aggregation and atomic paired OFFSET propose + confirm + auto-SETTLED + reject + over-amount 400', async () => {
    const { andi, abdul, eventAId, eventBId } = await setupCrossDebtScenario();

    // Check /debts for Abdul before offset: owes 13k in Event B, owed 15k in Event A
    const debtsBefore = await abdul.agent.get('/debts');
    expect(debtsBefore.status).toBe(200);
    expect(debtsBefore.body.summary).toEqual({
      totalIOwe: 13000,
      totalOwedToMe: 15000,
      netOverall: 2000,
    });
    expect(debtsBefore.body.people).toHaveLength(1);
    expect(debtsBefore.body.people[0].canOffset).toBe(true);
    expect(debtsBefore.body.people[0].maxOffsetAmount).toBe(13000);

    // Same event -> 400
    const sameEvent = await abdul.agent.post('/settlements/offset').send({
      sourceEventId: eventBId,
      targetEventId: eventBId,
      counterpartyUserId: andi.user.id,
      amount: 5000,
    });
    expect(sameEvent.status).toBe(400);

    // Over-amount (14k > 13k) -> 400
    const overOffset = await abdul.agent.post('/settlements/offset').send({
      sourceEventId: eventBId,
      targetEventId: eventAId,
      counterpartyUserId: andi.user.id,
      amount: 14000,
    });
    expect(overOffset.status).toBe(400);

    // 1. Propose offset of 5000 then reject -> both paired records become REJECTED
    const propRej = await abdul.agent.post('/settlements/offset').send({
      sourceEventId: eventBId,
      targetEventId: eventAId,
      counterpartyUserId: andi.user.id,
      amount: 5000,
      note: 'Test reject',
    });
    expect(propRej.status).toBe(201);
    const rejOffsetRes = await andi.agent.patch(
      `/settlements/${propRej.body.targetSettlement.id}/reject`,
    );
    expect(rejOffsetRes.status).toBe(200);
    expect(rejOffsetRes.body.settlement.status).toBe(SettlementStatus.REJECTED);
    expect(rejOffsetRes.body.pairedSettlement.status).toBe(
      SettlementStatus.REJECTED,
    );

    // 2. Propose full offset of 13000 (source=Event B, target=Event A)
    const propOk = await abdul.agent.post('/settlements/offset').send({
      sourceEventId: eventBId,
      targetEventId: eventAId,
      counterpartyUserId: andi.user.id,
      amount: 13000,
      note: 'Potong utang ngopi pakai utang penyetan ya rek!',
    });
    expect(propOk.status).toBe(201);
    const srcS = propOk.body.sourceSettlement;
    const tgtS = propOk.body.targetSettlement;
    expect(srcS.method).toBe(SettlementMethod.OFFSET);
    expect(tgtS.method).toBe(SettlementMethod.OFFSET);
    expect(srcS.offsetPairId).toBe(tgtS.id);
    expect(tgtS.offsetPairId).toBe(srcS.id);
    expect(srcS.offsetRefEventId).toBe(eventAId);
    expect(tgtS.offsetRefEventId).toBe(eventBId);

    // Proposer Abdul cannot confirm -> 403
    const selfConfirm = await abdul.agent.patch(
      `/settlements/${srcS.id}/confirm`,
    );
    expect(selfConfirm.status).toBe(403);

    // Counterparty Andi confirms via the SECOND paired record -> BOTH become CONFIRMED!
    const confirmRes = await andi.agent.patch(
      `/settlements/${tgtS.id}/confirm`,
    );
    expect(confirmRes.status).toBe(200);
    expect(confirmRes.body.settlement.status).toBe(SettlementStatus.CONFIRMED);
    expect(confirmRes.body.pairedSettlement.status).toBe(
      SettlementStatus.CONFIRMED,
    );

    // Event B is now SETTLED (13k fully cleared), Event A remains OPEN (Andi owes Abdul 2k remaining)
    expect(confirmRes.body.eventStatuses[eventBId]).toBe(EventStatus.SETTLED);
    expect(confirmRes.body.eventStatuses[eventAId]).toBe(EventStatus.OPEN);

    const debtsAfter = await abdul.agent.get('/debts');
    expect(debtsAfter.body.summary).toEqual({
      totalIOwe: 0,
      totalOwedToMe: 2000,
      netOverall: 2000,
    });
    expect(debtsAfter.body.people[0].canOffset).toBe(false);
  });
});
