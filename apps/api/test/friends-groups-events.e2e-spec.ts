import { ExpenseCategory, SplitType } from '@prisma/client';
import {
  createAuthedUser,
  createTestApp,
  inviteAndAcceptGroupMember,
  TestAppContext,
  truncateDatabase,
} from './test-app.helper';

describe('Phase 4 E2E — Friends, Groups & Events', () => {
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

  describe('Friends workflow & edge cases', () => {
    it('prevents self-friending (400), rejects duplicates (409), and auto-accepts mutual pending requests', async () => {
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

      // Cannot befriend self -> 400
      const selfRes = await andi.agent
        .post('/friends/requests')
        .send({ addresseeId: andi.user.id });
      expect(selfRes.status).toBe(400);

      // Andi sends request to Abdul
      const reqRes = await andi.agent
        .post('/friends/requests')
        .send({ addresseeId: abdul.user.id });
      expect(reqRes.status).toBe(201);
      expect(reqRes.body.friendship.status).toBe('PENDING');
      expect(reqRes.body.autoAccepted).toBe(false);

      // Duplicate request -> 409
      const dupRes = await andi.agent
        .post('/friends/requests')
        .send({ addresseeId: abdul.user.id });
      expect(dupRes.status).toBe(409);

      // Requester cannot accept their own outgoing request -> 403
      const illegalAccept = await andi.agent.patch(
        `/friends/requests/${reqRes.body.friendship.id}/accept`,
      );
      expect(illegalAccept.status).toBe(403);

      // Abdul also sends request to Andi -> auto-accepts into ACCEPTED!
      const mutualRes = await abdul.agent
        .post('/friends/requests')
        .send({ identifier: 'andi' });
      expect(mutualRes.status).toBe(201);
      expect(mutualRes.body.autoAccepted).toBe(true);
      expect(mutualRes.body.friendship.status).toBe('ACCEPTED');

      // Only one friendship row exists for the pair
      const count = await ctx.prisma.friendship.count();
      expect(count).toBe(1);

      // Friends list returns accepted friend with email visible
      const listRes = await andi.agent.get('/friends?q=abdul&page=1&limit=10');
      expect(listRes.status).toBe(200);
      expect(listRes.body.data).toHaveLength(1);
      expect(listRes.body.data[0].user.email).toBe('abdul@example.com');
    });

    it('supports explicit accept, reject + re-request preserving 1 row, and friend deletion', async () => {
      const andi = await createAuthedUser(ctx.app, {
        name: 'Andi',
        username: 'andi',
        email: 'andi@example.com',
      });
      const budi = await createAuthedUser(ctx.app, {
        name: 'Budi',
        username: 'budi',
        email: 'budi@example.com',
      });

      const req1 = await andi.agent
        .post('/friends/requests')
        .send({ identifier: 'budi@example.com' });
      expect(req1.status).toBe(201);

      const rejRes = await budi.agent.patch(
        `/friends/requests/${req1.body.friendship.id}/reject`,
      );
      expect(rejRes.status).toBe(200);
      expect(rejRes.body.friendship.status).toBe('REJECTED');

      // Re-sending reuses the single row
      const req2 = await budi.agent
        .post('/friends/requests')
        .send({ addresseeId: andi.user.id });
      expect(req2.status).toBe(201);
      expect(await ctx.prisma.friendship.count()).toBe(1);

      const acceptRes = await andi.agent.patch(
        `/friends/requests/${req2.body.friendship.id}/accept`,
      );
      expect(acceptRes.status).toBe(200);
      expect(acceptRes.body.friendship.status).toBe('ACCEPTED');

      const delRes = await andi.agent.delete(
        `/friends/${req2.body.friendship.id}`,
      );
      expect(delRes.status).toBe(200);
      expect(await ctx.prisma.friendship.count()).toBe(0);
    });
  });

  describe('Groups CRUD, RBAC & member balance lock', () => {
    it('enforces group CRUD, admin-only mutations (403), missing IDs (404), and member addition by friend or exact identifier', async () => {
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

      // Missing required name -> 400
      const badGroup = await andi.agent.post('/groups').send({});
      expect(badGroup.status).toBe(400);

      // Missing group -> 404
      const missingGroup = await andi.agent.get('/groups/nonexistent-id');
      expect(missingGroup.status).toBe(404);

      // Create group
      const createRes = await andi.agent.post('/groups').send({
        name: 'Anak Kos',
        description: 'Grup patungan',
      });
      expect(createRes.status).toBe(201);
      const groupId = createRes.body.group.id;

      // Non-member cannot read group -> 403
      const outsiderGet = await abdul.agent.get(`/groups/${groupId}`);
      expect(outsiderGet.status).toBe(403);

      // Adding non-friend via userId -> 400
      const notFriendRes = await andi.agent
        .post(`/groups/${groupId}/members`)
        .send({ userId: abdul.user.id });
      expect(notFriendRes.status).toBe(400);

      // Adding non-friend via exact username creates a PENDING verification invite (not yet a member!)
      const inviteRes = await andi.agent
        .post(`/groups/${groupId}/members`)
        .send({ identifier: '@abdul' });
      expect(inviteRes.status).toBe(201);
      expect(inviteRes.body.addedDirectly).toBe(false);
      expect(inviteRes.body.invitationPending).toBe(true);
      const firstInviteId = inviteRes.body.invitation.id;

      // Duplicate pending invite is rejected (409)
      expect(
        (
          await andi.agent
            .post(`/groups/${groupId}/members`)
            .send({ identifier: 'abdul' })
        ).status,
      ).toBe(409);

      // Before accepting, Abdul still cannot access group (403)
      expect((await abdul.agent.get(`/groups/${groupId}`)).status).toBe(403);

      // Invite email includes /groups?tab=invitations deep-link
      const inviteEmailCall = ctx.mailMock.sendMail.mock.calls.find(
        ([mail]) =>
          mail.to === 'abdul@example.com' &&
          typeof mail.html === 'string' &&
          mail.html.includes('/groups?tab=invitations'),
      );
      expect(inviteEmailCall).toBeDefined();

      // Admin sees pending invitation on group detail; Abdul sees it on /groups/invitations
      const adminGroupView = await andi.agent.get(`/groups/${groupId}`);
      expect(adminGroupView.body.group.pendingInvitations).toHaveLength(1);
      const abdulInvites = await abdul.agent.get('/groups/invitations');
      expect(abdulInvites.status).toBe(200);
      expect(abdulInvites.body.data).toHaveLength(1);

      // Outsider Budi cannot accept/reject Abdul's invitation (403); missing invite -> 404
      expect(
        (await budi.agent.patch(`/groups/invitations/${firstInviteId}/accept`))
          .status,
      ).toBe(403);
      expect(
        (await budi.agent.patch(`/groups/invitations/${firstInviteId}/reject`))
          .status,
      ).toBe(403);
      expect(
        (await abdul.agent.patch('/groups/invitations/no-such-id/accept')).status,
      ).toBe(404);
      expect(
        (await abdul.agent.patch('/groups/invitations/no-such-id/reject')).status,
      ).toBe(404);

      // Abdul rejects -> still not a member, cannot re-reject (400)
      const rejectRes = await abdul.agent.patch(
        `/groups/invitations/${firstInviteId}/reject`,
      );
      expect(rejectRes.status).toBe(200);
      expect((await abdul.agent.get(`/groups/${groupId}`)).status).toBe(403);
      expect(
        (await abdul.agent.patch(`/groups/invitations/${firstInviteId}/accept`))
          .status,
      ).toBe(400);
      expect(
        (await abdul.agent.patch(`/groups/invitations/${firstInviteId}/reject`))
          .status,
      ).toBe(400);

      // Admin cannot cancel already-rejected invite (400) or missing invite (404)
      expect(
        (
          await andi.agent.delete(
            `/groups/${groupId}/invitations/${firstInviteId}`,
          )
        ).status,
      ).toBe(400);
      expect(
        (await andi.agent.delete(`/groups/${groupId}/invitations/missing-id`))
          .status,
      ).toBe(404);

      // Admin re-invites Abdul, cancels it cleanly, then invites again and Abdul accepts!
      const reinvite1 = await andi.agent
        .post(`/groups/${groupId}/members`)
        .send({ identifier: 'abdul' });
      expect(reinvite1.status).toBe(201);
      expect(
        (
          await andi.agent.delete(
            `/groups/${groupId}/invitations/${reinvite1.body.invitation.id}`,
          )
        ).status,
      ).toBe(200);

      const reinvite2 = await andi.agent
        .post(`/groups/${groupId}/members`)
        .send({ identifier: 'abdul' });
      expect(reinvite2.status).toBe(201);
      const acceptInviteRes = await abdul.agent.patch(
        `/groups/invitations/${reinvite2.body.invitation.id}/accept`,
      );
      expect(acceptInviteRes.status).toBe(200);
      expect(acceptInviteRes.body.member.userId).toBe(abdul.user.id);

      // Non-admin member cannot PATCH or DELETE group or add members -> 403
      const memberPatch = await abdul.agent
        .patch(`/groups/${groupId}`)
        .send({ name: 'Hijacked' });
      expect(memberPatch.status).toBe(403);

      const memberDelete = await abdul.agent.delete(`/groups/${groupId}`);
      expect(memberDelete.status).toBe(403);

      const memberAdd = await abdul.agent
        .post(`/groups/${groupId}/members`)
        .send({ identifier: 'budi' });
      expect(memberAdd.status).toBe(403);

      // Befriend Budi and add via identifier -> already friends bypasses verification and joins immediately!
      const req = await andi.agent
        .post('/friends/requests')
        .send({ addresseeId: budi.user.id });
      await budi.agent.patch(`/friends/requests/${req.body.friendship.id}/accept`);

      const addFriendRes = await andi.agent
        .post(`/groups/${groupId}/members`)
        .send({ identifier: 'budi' });
      expect(addFriendRes.status).toBe(201);
      expect(addFriendRes.body.addedDirectly).toBe(true);
      expect(addFriendRes.body.invitationPending).toBe(false);
      expect((await budi.agent.get(`/groups/${groupId}`)).status).toBe(200);

      // Admin updates group
      const adminPatch = await andi.agent
        .patch(`/groups/${groupId}`)
        .send({ name: 'Anak Kos Updated' });
      expect(adminPatch.status).toBe(200);
      expect(adminPatch.body.group.name).toBe('Anak Kos Updated');

      // Member with zero balance can leave/be removed
      const removeBudi = await andi.agent.delete(
        `/groups/${groupId}/members/${budi.user.id}`,
      );
      expect(removeBudi.status).toBe(200);
    });

    it('blocks removing or leaving a group while the member has non-zero net balance (409)', async () => {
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

      const groupRes = await andi.agent.post('/groups').send({ name: 'Kos' });
      const groupId = groupRes.body.group.id;
      await inviteAndAcceptGroupMember(andi, abdul, groupId);

      const eventRes = await andi.agent
        .post(`/groups/${groupId}/events`)
        .send({ title: 'Makan', eventDate: '2026-12-20T12:00:00.000Z' });
      const eventId = eventRes.body.event.id;

      // Insert an expense directly so Abdul owes Andi Rp15.000
      await ctx.prisma.expense.create({
        data: {
          eventId,
          paidById: andi.user.id,
          createdById: andi.user.id,
          title: 'Sate',
          category: ExpenseCategory.FOOD,
          splitType: SplitType.EQUAL,
          subtotalAmount: 30000,
          taxAndServiceAmount: 0,
          discountAmount: 0,
          totalAmount: 30000,
          shares: {
            create: [
              { userId: andi.user.id, amountOwed: 15000 },
              { userId: abdul.user.id, amountOwed: 15000 },
            ],
          },
        },
      });

      const selfLeaveBlocked = await abdul.agent.delete(
        `/groups/${groupId}/members/${abdul.user.id}`,
      );
      expect(selfLeaveBlocked.status).toBe(409);

      const adminRemoveBlocked = await andi.agent.delete(
        `/groups/${groupId}/members/${abdul.user.id}`,
      );
      expect(adminRemoveBlocked.status).toBe(409);

      // Admin also cannot leave while having unsettled balance (409)
      const adminLeaveUnsettled = await andi.agent.delete(
        `/groups/${groupId}/members/${andi.user.id}`,
      );
      expect(adminLeaveUnsettled.status).toBe(409);

      // Event and Group with unsettled balances cannot be deleted (409)
      const deleteUnsettledEvent = await andi.agent.delete(`/events/${eventId}`);
      expect(deleteUnsettledEvent.status).toBe(409);

      const deleteGroupWithOthers = await andi.agent.delete(`/groups/${groupId}`);
      expect(deleteGroupWithOthers.status).toBe(409);

      // New event creation sent email with direct deep-link to Abdul
      const eventEmailCall = ctx.mailMock.sendMail.mock.calls.find(
        ([mail]) =>
          mail.to === 'abdul@example.com' &&
          typeof mail.html === 'string' &&
          mail.html.includes(`/events/${eventId}`),
      );
      expect(eventEmailCall).toBeDefined();

      // Promote Abdul to Admin -> sends email with /groups/:groupId, prevents duplicate promote (409)
      const promoteRes = await andi.agent.patch(
        `/groups/${groupId}/members/${abdul.user.id}/promote`,
      );
      expect(promoteRes.status).toBe(200);
      expect(promoteRes.body.member.role).toBe('ADMIN');

      const dupPromote = await andi.agent.patch(
        `/groups/${groupId}/members/${abdul.user.id}/promote`,
      );
      expect(dupPromote.status).toBe(409);

      // Pending settlement still blocks leaving even after promotion
      const settleRes = await abdul.agent
        .post(`/events/${eventId}/settlements`)
        .send({ toUserId: andi.user.id, amount: 15000 });
      expect(settleRes.status).toBe(201);

      const adminLeavePending = await andi.agent.delete(
        `/groups/${groupId}/members/${andi.user.id}`,
      );
      expect(adminLeavePending.status).toBe(409);

      // Confirm settlement -> balance becomes 0 -> original Admin can now leave cleanly (Abdul remains Admin!)
      const confirmRes = await andi.agent.patch(
        `/settlements/${settleRes.body.settlement.id}/confirm`,
      );
      expect(confirmRes.status).toBe(200);

      // Even when 100% settled, group still cannot be deleted while other member remains (409)
      const deleteGroupStillHasOthers = await andi.agent.delete(
        `/groups/${groupId}`,
      );
      expect(deleteGroupStillHasOthers.status).toBe(409);

      // Original Admin leaves cleanly because balances are settled AND Abdul is now Admin
      const andiLeaves = await andi.agent.delete(
        `/groups/${groupId}/members/${andi.user.id}`,
      );
      expect(andiLeaves.status).toBe(200);

      // Now Abdul is sole member + 100% settled -> deleting group succeeds (200)
      const abdulDeletes = await abdul.agent.delete(`/groups/${groupId}`);
      expect(abdulDeletes.status).toBe(200);
    });

    it('includes direct /friends?tab=PENDING_INCOMING deep-link in friend request email', async () => {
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

      const reqRes = await andi.agent
        .post('/friends/requests')
        .send({ addresseeId: abdul.user.id });
      expect(reqRes.status).toBe(201);

      const friendEmailCall = ctx.mailMock.sendMail.mock.calls.find(
        ([mail]) =>
          mail.to === 'abdul@example.com' &&
          typeof mail.text === 'string' &&
          mail.text.includes('/friends?tab=PENDING_INCOMING') &&
          typeof mail.html === 'string' &&
          mail.html.includes('/friends?tab=PENDING_INCOMING'),
      );
      expect(friendEmailCall).toBeDefined();
    });
  });

  describe('Events CRUD, RBAC, search, filter & pagination', () => {
    it('supports creating, searching, filtering, paginating, updating, and deleting events with RBAC', async () => {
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

      const groupRes = await andi.agent.post('/groups').send({ name: 'Trip Bali' });
      const groupId = groupRes.body.group.id;
      await inviteAndAcceptGroupMember(andi, abdul, groupId);

      const ev1 = await andi.agent.post(`/groups/${groupId}/events`).send({
        title: 'Makan Malam Pantai',
        description: 'Seafood',
        eventDate: '2026-12-10T10:00:00.000Z',
      });
      expect(ev1.status).toBe(201);

      const ev2 = await abdul.agent.post(`/groups/${groupId}/events`).send({
        title: 'Sewa Motor',
        description: 'Transport keliling',
        eventDate: '2026-12-15T10:00:00.000Z',
      });
      expect(ev2.status).toBe(201);

      // Outsider blocked from reading event -> 403
      const outsiderEvent = await outsider.agent.get(`/events/${ev1.body.event.id}`);
      expect(outsiderEvent.status).toBe(403);

      // Missing event -> 404
      const missingEvent = await andi.agent.get('/events/no-such-event');
      expect(missingEvent.status).toBe(404);

      // Search & date filter + pagination
      const searchRes = await andi.agent.get(
        `/groups/${groupId}/events?q=motor&from=2026-12-12&to=2026-12-20&page=1&limit=1`,
      );
      expect(searchRes.status).toBe(200);
      expect(searchRes.body.data).toHaveLength(1);
      expect(searchRes.body.data[0].title).toBe('Sewa Motor');
      expect(searchRes.body.meta.total).toBe(1);

      const paginatedRes = await andi.agent.get(
        `/groups/${groupId}/events?page=1&limit=1`,
      );
      expect(paginatedRes.body.data).toHaveLength(1);
      expect(paginatedRes.body.meta).toMatchObject({
        page: 1,
        limit: 1,
        total: 2,
        totalPages: 2,
        hasNextPage: true,
        hasPrevPage: false,
      });

      // Member Abdul cannot edit Andi's event -> 403
      const forbiddenPatch = await abdul.agent
        .patch(`/events/${ev1.body.event.id}`)
        .send({ title: 'Diubah' });
      expect(forbiddenPatch.status).toBe(403);

      // Group Admin Andi CAN edit Abdul's event -> 200
      const adminPatch = await andi.agent
        .patch(`/events/${ev2.body.event.id}`)
        .send({ title: 'Sewa Motor Harian' });
      expect(adminPatch.status).toBe(200);
      expect(adminPatch.body.event.title).toBe('Sewa Motor Harian');

      // Delete event
      const delRes = await abdul.agent.delete(`/events/${ev2.body.event.id}`);
      expect(delRes.status).toBe(200);
    });
  });
});
