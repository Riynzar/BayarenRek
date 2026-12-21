import { NotificationType, SettlementStatus } from '@prisma/client';
import { ReminderCronService } from './reminder-cron.service';

describe('ReminderCronService (unit)', () => {
  const baseNow = new Date('2026-12-21T02:00:00.000Z'); // 09:00 Asia/Jakarta
  const daysAgo = (days: number) =>
    new Date(baseNow.getTime() - days * 24 * 60 * 60 * 1000);

  function buildEventFixture(options: {
    ageDays: number;
    hasPending?: boolean;
    lastRemindedAt?: Date;
  }) {
    return {
      id: 'ev1',
      title: 'Makan Penyetan',
      group: {
        members: [
          { user: { id: 'andi', name: 'Andi', username: 'andi', avatarPath: null } },
          { user: { id: 'abdul', name: 'Abdul', username: 'abdul', avatarPath: null } },
        ],
      },
      expenses: [
        {
          id: 'exp1',
          paidById: 'andi',
          totalAmount: 30000,
          createdAt: daysAgo(options.ageDays),
          shares: [
            { userId: 'andi', amountOwed: 15000 },
            { userId: 'abdul', amountOwed: 15000 },
          ],
        },
      ],
      settlements: options.hasPending
        ? [
            {
              fromUserId: 'abdul',
              toUserId: 'andi',
              amount: 15000,
              status: SettlementStatus.PENDING_CONFIRMATION,
            },
          ]
        : [],
      reminderLogs: options.lastRemindedAt
        ? [
            {
              eventId: 'ev1',
              fromUserId: 'abdul',
              toUserId: 'andi',
              lastRemindedAt: options.lastRemindedAt,
            },
          ]
        : [],
    };
  }

  it('emails debtor on 3-day multiples with playful message and records ReminderLog', async () => {
    const prismaMock = {
      event: {
        findMany: jest.fn().mockResolvedValue([buildEventFixture({ ageDays: 3 })]),
      },
      reminderLog: {
        upsert: jest.fn().mockResolvedValue({}),
      },
    };
    const notifyMock = {
      notifyUser: jest.fn().mockResolvedValue(undefined),
    };

    const service = new ReminderCronService(
      prismaMock as never,
      notifyMock as never,
    );

    const sentCount = await service.runDebtReminders(baseNow);
    expect(sentCount).toBe(1);
    expect(prismaMock.reminderLog.upsert).toHaveBeenCalledTimes(1);
    expect(notifyMock.notifyUser).toHaveBeenCalledWith(
      expect.objectContaining({
        userId: 'abdul',
        type: NotificationType.REMINDER,
        sendEmail: true,
        message: expect.stringContaining('sudah 3 hari nih. Bayaren yuk!'),
      }),
    );
  });

  it('skips non-3-day multiples (e.g., 2 days or 4 days)', async () => {
    const prismaMock = {
      event: {
        findMany: jest.fn().mockResolvedValue([buildEventFixture({ ageDays: 4 })]),
      },
      reminderLog: { upsert: jest.fn() },
    };
    const notifyMock = { notifyUser: jest.fn() };

    const service = new ReminderCronService(
      prismaMock as never,
      notifyMock as never,
    );

    const sentCount = await service.runDebtReminders(baseNow);
    expect(sentCount).toBe(0);
    expect(notifyMock.notifyUser).not.toHaveBeenCalled();
  });

  it('skips debts that have a PENDING_CONFIRMATION settlement', async () => {
    const prismaMock = {
      event: {
        findMany: jest
          .fn()
          .mockResolvedValue([buildEventFixture({ ageDays: 6, hasPending: true })]),
      },
      reminderLog: { upsert: jest.fn() },
    };
    const notifyMock = { notifyUser: jest.fn() };

    const service = new ReminderCronService(
      prismaMock as never,
      notifyMock as never,
    );

    const sentCount = await service.runDebtReminders(baseNow);
    expect(sentCount).toBe(0);
    expect(notifyMock.notifyUser).not.toHaveBeenCalled();
  });

  it('prevents duplicate reminder on the same day via ReminderLog', async () => {
    const prismaMock = {
      event: {
        findMany: jest.fn().mockResolvedValue([
          buildEventFixture({
            ageDays: 3,
            lastRemindedAt: new Date('2026-12-21T01:00:00.000Z'), // Same Jakarta calendar day
          }),
        ]),
      },
      reminderLog: { upsert: jest.fn() },
    };
    const notifyMock = { notifyUser: jest.fn() };

    const service = new ReminderCronService(
      prismaMock as never,
      notifyMock as never,
    );

    const sentCount = await service.runDebtReminders(baseNow);
    expect(sentCount).toBe(0);
    expect(notifyMock.notifyUser).not.toHaveBeenCalled();
  });
});
