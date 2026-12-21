import { SystemRole } from '@prisma/client';
import request from 'supertest';
import {
  createAuthedUser,
  createTestApp,
  TestAppContext,
  truncateDatabase,
} from './test-app.helper';

describe('Admin Website E2E — RBAC, Overview, User Management, Suspend & Groups Monitor', () => {
  let ctx: TestAppContext;

  beforeAll(async () => {
    ctx = await createTestApp();
  });

  beforeEach(async () => {
    await truncateDatabase(ctx.prisma);
    ctx.mailMock.sendMail.mockReset();
    ctx.mailMock.sendMail.mockResolvedValue(true);
  });

  afterAll(async () => {
    await ctx.close();
  });

  it('blocks unauthenticated (401) and non-admin (403) callers, and allows System ADMIN full control', async () => {
    const server = ctx.app.getHttpServer();

    const noAuthRes = await request(server).get('/admin/overview');
    expect(noAuthRes.status).toBe(401);

    const admin = await createAuthedUser(ctx.app, {
      name: 'Super Admin',
      username: 'superadmin',
      email: 'admin@example.com',
    });
    const member = await createAuthedUser(ctx.app, {
      name: 'Regular User',
      username: 'regular_user',
      email: 'user@example.com',
    });

    // Regular user cannot access any /admin endpoint (403)
    expect((await member.agent.get('/admin/overview')).status).toBe(403);
    expect((await member.agent.get('/admin/users')).status).toBe(403);
    expect((await member.agent.get('/admin/groups')).status).toBe(403);
    expect((await member.agent.post('/admin/reminders/trigger')).status).toBe(403);

    // Promote first user to SystemRole.ADMIN in DB
    await ctx.prisma.user.update({
      where: { id: admin.user.id },
      data: { systemRole: SystemRole.ADMIN },
    });

    const meAdmin = await admin.agent.get('/auth/me');
    expect(meAdmin.status).toBe(200);
    expect(meAdmin.body.user.systemRole).toBe('ADMIN');

    // Create a group & event as regular user to verify platform-wide monitoring
    const grp = await member.agent.post('/groups').send({ name: 'Tim Malang' });
    expect(grp.status).toBe(201);
    const ev = await member.agent
      .post(`/groups/${grp.body.group.id}/events`)
      .send({ title: 'Bakso President', eventDate: '2026-12-21T12:00:00.000Z' });
    expect(ev.status).toBe(201);

    // Overview returns counts and system health
    const overviewRes = await admin.agent.get('/admin/overview');
    expect(overviewRes.status).toBe(200);
    expect(overviewRes.body.counts.users).toBe(2);
    expect(overviewRes.body.counts.admins).toBe(1);
    expect(overviewRes.body.counts.groups).toBe(1);
    expect(overviewRes.body.counts.events).toBe(1);
    expect(overviewRes.body.health.database).toBe(true);

    // List users with search & filters (never leaks passwordHash)
    const usersRes = await admin.agent.get(
      '/admin/users?q=regular&role=USER&status=ACTIVE&page=1&limit=10',
    );
    expect(usersRes.status).toBe(200);
    expect(usersRes.body.data).toHaveLength(1);
    expect(usersRes.body.data[0].username).toBe('regular_user');
    expect(usersRes.body.data[0].passwordHash).toBeUndefined();

    // Cannot demote or suspend self (400)
    expect(
      (
        await admin.agent
          .patch(`/admin/users/${admin.user.id}/role`)
          .send({ systemRole: 'USER' })
      ).status,
    ).toBe(400);
    expect(
      (
        await admin.agent
          .patch(`/admin/users/${admin.user.id}/suspend`)
          .send({ isSuspended: true })
      ).status,
    ).toBe(400);

    // Promote regular user to ADMIN, then demote back to USER
    const promoteRes = await admin.agent
      .patch(`/admin/users/${member.user.id}/role`)
      .send({ systemRole: 'ADMIN' });
    expect(promoteRes.status).toBe(200);
    expect(promoteRes.body.user.systemRole).toBe('ADMIN');

    const demoteRes = await admin.agent
      .patch(`/admin/users/${member.user.id}/role`)
      .send({ systemRole: 'USER' });
    expect(demoteRes.status).toBe(200);
    expect(demoteRes.body.user.systemRole).toBe('USER');

    // Suspend regular user -> immediately blocked on /auth/me and /auth/login (403)
    const suspendRes = await admin.agent
      .patch(`/admin/users/${member.user.id}/suspend`)
      .send({ isSuspended: true });
    expect(suspendRes.status).toBe(200);
    expect(suspendRes.body.user.isSuspended).toBe(true);

    expect((await member.agent.get('/auth/me')).status).toBe(403);
    const suspendedLogin = await request(server)
      .post('/auth/login')
      .send({ identifier: 'regular_user', password: 'Password123!' });
    expect(suspendedLogin.status).toBe(403);

    // Reactivate -> login works again (200)
    const reactivateRes = await admin.agent
      .patch(`/admin/users/${member.user.id}/suspend`)
      .send({ isSuspended: false });
    expect(reactivateRes.status).toBe(200);
    expect(reactivateRes.body.user.isSuspended).toBe(false);

    const activeLogin = await member.agent
      .post('/auth/login')
      .send({ identifier: 'regular_user', password: 'Password123!' });
    expect(activeLogin.status).toBe(200);

    // Force-revoke sessions works (200)
    const revokeRes = await admin.agent.post(
      `/admin/users/${member.user.id}/revoke-sessions`,
    );
    expect(revokeRes.status).toBe(200);
    expect(revokeRes.body.revokedCount).toBeGreaterThanOrEqual(1);

    // Monitor all groups across system (both filtered and unfiltered, with expenses)
    const expRes = await member.agent
      .post(`/events/${ev.body.event.id}/expenses`)
      .send({
        title: 'Bakso Komplit',
        category: 'FOOD',
        subtotalAmount: 45000,
        paidById: member.user.id,
        splitType: 'EQUAL',
        participantIds: [member.user.id],
      });
    expect(expRes.status).toBe(201);

    const groupsRes = await admin.agent.get('/admin/groups?q=Malang');
    expect(groupsRes.status).toBe(200);
    expect(groupsRes.body.data).toHaveLength(1);
    expect(groupsRes.body.data[0].name).toBe('Tim Malang');
    expect(groupsRes.body.data[0].totalExpenseAmount).toBe(45000);

    const allGroupsRes = await admin.agent.get('/admin/groups');
    expect(allGroupsRes.status).toBe(200);
    expect(allGroupsRes.body.data).toHaveLength(1);

    // Filter users with default query and SUSPENDED status
    const defaultUsersRes = await admin.agent.get('/admin/users');
    expect(defaultUsersRes.status).toBe(200);
    expect(defaultUsersRes.body.data).toHaveLength(2);

    // Promote member to ADMIN, then suspend member while another admin is active
    expect(
      (
        await admin.agent
          .patch(`/admin/users/${member.user.id}/role`)
          .send({ systemRole: 'ADMIN' })
      ).status,
    ).toBe(200);
    expect(
      (
        await admin.agent
          .patch(`/admin/users/${member.user.id}/suspend`)
          .send({ isSuspended: true })
      ).status,
    ).toBe(200);

    const suspendedOnlyRes = await admin.agent.get(
      '/admin/users?status=SUSPENDED&role=ALL',
    );
    expect(suspendedOnlyRes.status).toBe(200);
    expect(suspendedOnlyRes.body.data).toHaveLength(1);
    expect(suspendedOnlyRes.body.data[0].id).toBe(member.user.id);

    // Non-existent user returns 404 across role, suspend, and revoke endpoints
    const missingId = '00000000-0000-4000-8000-000000000000';
    expect(
      (
        await admin.agent
          .patch(`/admin/users/${missingId}/role`)
          .send({ systemRole: 'ADMIN' })
      ).status,
    ).toBe(404);
    expect(
      (
        await admin.agent
          .patch(`/admin/users/${missingId}/suspend`)
          .send({ isSuspended: true })
      ).status,
    ).toBe(404);
    expect(
      (await admin.agent.post(`/admin/users/${missingId}/revoke-sessions`))
        .status,
    ).toBe(404);

    // Trigger debt reminders manually
    const triggerRes = await admin.agent.post('/admin/reminders/trigger');
    expect(triggerRes.status).toBe(200);
    expect(typeof triggerRes.body.sentCount).toBe('number');
  });
});
