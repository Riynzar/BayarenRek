import {
  createAuthedUser,
  createTestApp,
  TestAppContext,
  truncateDatabase,
} from './test-app.helper';

describe('Phase 7 E2E — Notifications, Email Triggers & Web Push Subscription', () => {
  let ctx: TestAppContext;

  beforeAll(async () => {
    ctx = await createTestApp();
  });

  beforeEach(async () => {
    await truncateDatabase(ctx.prisma);
    ctx.mailMock.sendMail.mockClear();
    ctx.webPushMock.sendToUser.mockClear();
  });

  afterAll(async () => {
    await ctx.close();
  });

  it('dispatches in-app & email notifications on friend, group, expense, and settlement events, supports filtering, mark-read, and push subscription', async () => {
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

    // Subscribe Abdul to Web Push
    const subRes = await abdul.agent
      .post('/notifications/push-subscription')
      .send({
        endpoint: 'https://push.example.com/sub/abdul',
        keys: { p256dh: 'p256dh_key', auth: 'auth_key' },
      });
    expect(subRes.status).toBe(201);
    expect(subRes.body.subscribed).toBe(true);

    const meWithPush = await abdul.agent.get('/auth/me');
    expect(meWithPush.body.user.hasPushSubscription).toBe(true);

    // 1. Friend request triggers FRIEND notification + email + web push for Abdul
    const fr = await andi.agent
      .post('/friends/requests')
      .send({ addresseeId: abdul.user.id });
    await abdul.agent.patch(`/friends/requests/${fr.body.friendship.id}/accept`);

    // 2. Group add triggers GROUP notification
    const g = await andi.agent.post('/groups').send({ name: 'Anak Kos' });
    const groupId = g.body.group.id;
    await andi.agent
      .post(`/groups/${groupId}/members`)
      .send({ userId: abdul.user.id });

    // 3. Expense triggers EXPENSE notification
    const ev = await andi.agent.post(`/groups/${groupId}/events`).send({
      title: 'Makan',
      eventDate: '2026-12-20T12:00:00.000Z',
    });
    const eventId = ev.body.event.id;
    await andi.agent.post(`/events/${eventId}/expenses`).send({
      title: 'Bakso',
      category: 'FOOD',
      paidById: andi.user.id,
      splitType: 'EQUAL',
      subtotalAmount: 20000,
      participantIds: [andi.user.id, abdul.user.id],
    });

    expect(ctx.mailMock.sendMail).toHaveBeenCalled();
    expect(ctx.webPushMock.sendToUser).toHaveBeenCalled();

    // List notifications with type & isRead filters
    const abdulNotifs = await abdul.agent.get(
      '/notifications?isRead=false&page=1&limit=10',
    );
    expect(abdulNotifs.status).toBe(200);
    expect(abdulNotifs.body.unreadCount).toBe(4); // FRIEND + GROUP invite + GROUP new event + EXPENSE
    expect(abdulNotifs.body.data).toHaveLength(4);

    const onlyExpense = await abdul.agent.get(
      '/notifications?type=EXPENSE&page=1&limit=10',
    );
    expect(onlyExpense.body.data).toHaveLength(1);
    const expNotifId = onlyExpense.body.data[0].id;

    // Another user cannot mark Abdul's notification as read -> 403
    const forbiddenRead = await andi.agent.patch(
      `/notifications/${expNotifId}/read`,
    );
    expect(forbiddenRead.status).toBe(403);

    // Abdul marks one read
    const readOne = await abdul.agent.patch(`/notifications/${expNotifId}/read`);
    expect(readOne.status).toBe(200);
    expect(readOne.body.notification.isRead).toBe(true);

    // Abdul marks all remaining read
    const readAll = await abdul.agent.patch('/notifications/read-all');
    expect(readAll.status).toBe(200);
    expect(readAll.body.updatedCount).toBe(3);

    const afterAll = await abdul.agent.get('/notifications?isRead=false');
    expect(afterAll.body.unreadCount).toBe(0);

    // Unsubscribe Web Push
    const delSub = await abdul.agent.delete('/notifications/push-subscription');
    expect(delSub.status).toBe(200);
    expect(delSub.body.subscribed).toBe(false);
  });
});
