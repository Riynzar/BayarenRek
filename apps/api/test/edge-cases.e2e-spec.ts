import {
  createAuthedUser,
  createTestApp,
  TestAppContext,
  truncateDatabase,
  VALID_PNG_BUFFER,
} from './test-app.helper';

describe('Coverage Edge Cases E2E — Groups, Friends, Users, Expenses & Settlements', () => {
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

  it('covers group list/detail/delete, sole-admin lock, friend statuses, and user profile/avatar edge cases', async () => {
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

    // Empty search q returns other users; username conflict on PATCH /users/me -> 409
    const allUsers = await andi.agent.get('/users/search');
    expect(allUsers.status).toBe(200);
    expect(allUsers.body.data).toHaveLength(1);

    const dupUsername = await andi.agent
      .patch('/users/me')
      .send({ username: 'abdul' });
    expect(dupUsername.status).toBe(409);

    const dupName = await andi.agent
      .patch('/users/me')
      .send({ name: 'aBdUl' });
    expect(dupName.status).toBe(409);

    const okSelfNameCase = await andi.agent
      .patch('/users/me')
      .send({ name: 'ANDI' });
    expect(okSelfNameCase.status).toBe(200);

    const okUsername = await andi.agent
      .patch('/users/me')
      .send({ username: 'andi_new' });
    expect(okUsername.status).toBe(200);

    // Upload avatar twice to cover old-avatar cleanup branch + missing file 400 + missing avatar 404
    const missingAvatar = await andi.agent.get(`/files/avatars/${abdul.user.id}`);
    expect(missingAvatar.status).toBe(404);

    const noFileAvatar = await andi.agent.post('/users/me/avatar');
    expect(noFileAvatar.status).toBe(400);

    await andi.agent
      .post('/users/me/avatar')
      .attach('avatar', VALID_PNG_BUFFER, { filename: 'a1.png', contentType: 'image/png' });
    const replaceAvatar = await andi.agent
      .post('/users/me/avatar')
      .attach('avatar', VALID_PNG_BUFFER, { filename: 'a2.png', contentType: 'image/png' });
    expect(replaceAvatar.status).toBe(201);

    // Friends edge cases: missing body 400, missing user 404, incoming/outgoing lists, already accepted 409
    expect((await andi.agent.post('/friends/requests').send({})).status).toBe(400);
    expect(
      (await andi.agent.post('/friends/requests').send({ identifier: 'nobody' })).status,
    ).toBe(404);

    const req = await andi.agent
      .post('/friends/requests')
      .send({ addresseeId: abdul.user.id });
    const fId = req.body.friendship.id;

    const outgoing = await andi.agent.get('/friends?status=PENDING_OUTGOING&q=abdul');
    expect(outgoing.body.data).toHaveLength(1);
    const incoming = await abdul.agent.get('/friends?status=PENDING_INCOMING&q=andi');
    expect(incoming.body.data).toHaveLength(1);

    await abdul.agent.patch(`/friends/requests/${fId}/accept`);
    // Already accepted -> 409 on re-request, 400 on re-accept/reject
    expect(
      (await andi.agent.post('/friends/requests').send({ addresseeId: abdul.user.id })).status,
    ).toBe(409);
    expect((await abdul.agent.patch(`/friends/requests/${fId}/accept`)).status).toBe(400);
    expect((await abdul.agent.patch(`/friends/requests/${fId}/reject`)).status).toBe(400);
    expect((await andi.agent.patch('/friends/requests/missing/accept')).status).toBe(404);
    expect((await andi.agent.delete('/friends/missing')).status).toBe(404);

    // Search now exposes accepted friend's email
    const searchFriend = await andi.agent.get('/users/search?q=abdul');
    expect(searchFriend.body.data[0].email).toBe('abdul@example.com');

    // Groups: list with q, get detail, duplicate member 409, sole admin leave 400, non-admin kick 403, delete group 200
    const gRes = await andi.agent
      .post('/groups')
      .send({ name: 'Tim PBKK', description: 'Kelompok Final' });
    const groupId = gRes.body.group.id;

    const listGroups = await andi.agent.get('/groups?q=pbkk&page=1&limit=5');
    expect(listGroups.status).toBe(200);
    expect(listGroups.body.data).toHaveLength(1);

    const groupDetail = await andi.agent.get(`/groups/${groupId}`);
    expect(groupDetail.status).toBe(200);
    expect(groupDetail.body.group.myRole).toBe('ADMIN');

    expect(
      (await andi.agent.post(`/groups/${groupId}/members`).send({})).status,
    ).toBe(400);
    expect(
      (await andi.agent.post(`/groups/${groupId}/members`).send({ identifier: 'nobody' })).status,
    ).toBe(404);

    await andi.agent
      .post(`/groups/${groupId}/members`)
      .send({ userId: abdul.user.id });
    expect(
      (await andi.agent.post(`/groups/${groupId}/members`).send({ userId: abdul.user.id })).status,
    ).toBe(409);

    // Non-admin Abdul cannot kick Andi (403); sole admin Andi cannot leave while Abdul is in group (400)
    expect(
      (await abdul.agent.delete(`/groups/${groupId}/members/${andi.user.id}`)).status,
    ).toBe(403);
    expect(
      (await andi.agent.delete(`/groups/${groupId}/members/${andi.user.id}`)).status,
    ).toBe(400);

    // Abdul self-leaves cleanly with zero balance, then Andi deletes group
    expect(
      (await abdul.agent.delete(`/groups/${groupId}/members/${abdul.user.id}`)).status,
    ).toBe(200);
    expect((await andi.agent.delete(`/groups/${groupId}`)).status).toBe(200);
  });

  it('covers expense detail/update/delete, offset cancel, pending /debts views, and error paths', async () => {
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

    const g = await andi.agent.post('/groups').send({ name: 'Kos' });
    const groupId = g.body.group.id;
    await andi.agent
      .post(`/groups/${groupId}/members`)
      .send({ identifier: 'abdul' });

    const evA = (
      await abdul.agent.post(`/groups/${groupId}/events`).send({
        title: 'Event A',
        eventDate: '2026-12-18T12:00:00.000Z',
      })
    ).body.event.id;
    const evB = (
      await andi.agent.post(`/groups/${groupId}/events`).send({
        title: 'Event B',
        eventDate: '2026-12-19T12:00:00.000Z',
      })
    ).body.event.id;

    // Expense CRUD: get, update ITEMIZED + receipt replace, delete unlocked expense
    const expA = await abdul.agent
      .post(`/events/${evA}/expenses`)
      .field('title', 'Penyetan')
      .field('category', 'FOOD')
      .field('paidById', abdul.user.id)
      .field('splitType', 'EQUAL')
      .field('subtotalAmount', '30000')
      .field('participantIds', JSON.stringify([andi.user.id, abdul.user.id]))
      .attach('receipt', VALID_PNG_BUFFER, { filename: 'r1.png', contentType: 'image/png' });
    const expAId = expA.body.expense.id;

    expect((await andi.agent.get(`/expenses/${expAId}`)).status).toBe(200);
    expect((await outsider.agent.get(`/expenses/${expAId}`)).status).toBe(403);

    // Update to ITEMIZED with replacement receipt
    const updA = await abdul.agent
      .patch(`/expenses/${expAId}`)
      .field('splitType', 'ITEMIZED')
      .field(
        'items',
        JSON.stringify([
          { name: 'Ayam', quantity: 2, price: 15000, assignedUserIds: [andi.user.id, abdul.user.id] },
        ]),
      )
      .attach('receipt', VALID_PNG_BUFFER, { filename: 'r2.png', contentType: 'image/png' });
    expect(updA.status).toBe(200);

    // Create & delete a temporary expense cleanly
    const tempExp = await andi.agent.post(`/events/${evB}/expenses`).send({
      title: 'Sementara',
      category: 'OTHER',
      paidById: andi.user.id,
      splitType: 'EQUAL',
      subtotalAmount: 10000,
      participantIds: [andi.user.id, abdul.user.id],
    });
    expect((await andi.agent.delete(`/expenses/${tempExp.body.expense.id}`)).status).toBe(200);

    // Add real Event B expense (26k -> Abdul owes Andi 13k)
    await andi.agent.post(`/events/${evB}/expenses`).send({
      title: 'Kopi',
      category: 'FOOD',
      paidById: andi.user.id,
      splitType: 'EQUAL',
      subtotalAmount: 26000,
      participantIds: [andi.user.id, abdul.user.id],
    });

    // Settlement error paths: self transfer 400, non-member toUserId 400, self offset 400, outsider offset 403
    expect(
      (
        await abdul.agent
          .post(`/events/${evB}/settlements`)
          .send({ toUserId: abdul.user.id, amount: 1000 })
      ).status,
    ).toBe(400);
    expect(
      (
        await abdul.agent
          .post(`/events/${evB}/settlements`)
          .send({ toUserId: outsider.user.id, amount: 1000 })
      ).status,
    ).toBe(400);
    expect(
      (
        await abdul.agent.post('/settlements/offset').send({
          sourceEventId: evB,
          targetEventId: evA,
          counterpartyUserId: abdul.user.id,
          amount: 1000,
        })
      ).status,
    ).toBe(400);
    expect(
      (
        await outsider.agent.post('/settlements/offset').send({
          sourceEventId: evB,
          targetEventId: evA,
          counterpartyUserId: andi.user.id,
          amount: 1000,
        })
      ).status,
    ).toBe(403);

    // Propose offset, verify /debts pendingIncoming (Andi) & pendingOutgoing (Abdul) deduplication, then cancel offset
    const off = await abdul.agent.post('/settlements/offset').send({
      sourceEventId: evB,
      targetEventId: evA,
      counterpartyUserId: andi.user.id,
      amount: 10000,
    });
    expect(off.status).toBe(201);

    const andiDebts = await andi.agent.get('/debts');
    expect(andiDebts.body.pendingIncoming).toHaveLength(1);
    const abdulDebts = await abdul.agent.get('/debts');
    expect(abdulDebts.body.pendingOutgoing).toHaveLength(1);

    // Cancel paired offset deletes both rows cleanly
    const cancelOff = await abdul.agent.patch(
      `/settlements/${off.body.sourceSettlement.id}/cancel`,
    );
    expect(cancelOff.status).toBe(200);
    expect(await ctx.prisma.settlement.count()).toBe(0);

    // Missing settlement IDs -> 404
    expect((await andi.agent.patch('/settlements/missing/confirm')).status).toBe(404);
    expect((await andi.agent.patch('/settlements/missing/reject')).status).toBe(404);
    expect((await andi.agent.patch('/settlements/missing/cancel')).status).toBe(404);
  });
});
