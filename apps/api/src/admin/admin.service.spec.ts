import { BadRequestException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { SystemRole } from '@prisma/client';
import { ReminderCronService } from '../notifications/reminder-cron.service';
import { PrismaService } from '../prisma/prisma.service';
import { AdminService } from './admin.service';

describe('AdminService (unit)', () => {
  const originalFetch = global.fetch;

  afterEach(() => {
    global.fetch = originalFetch;
    jest.restoreAllMocks();
  });

  function makeService(configValues: Record<string, string | undefined>) {
    const prisma = {
      user: {
        count: jest.fn().mockResolvedValue(1),
        findMany: jest.fn().mockResolvedValue([]),
        findUnique: jest.fn(),
        update: jest.fn(),
      },
      group: {
        count: jest.fn().mockResolvedValue(0),
        findMany: jest.fn().mockResolvedValue([]),
      },
      event: {
        count: jest.fn().mockResolvedValue(0),
      },
      expense: {
        aggregate: jest
          .fn()
          .mockResolvedValue({ _count: 0, _sum: { totalAmount: null } }),
      },
      settlement: {
        count: jest.fn().mockResolvedValue(0),
        aggregate: jest
          .fn()
          .mockResolvedValue({ _count: 0, _sum: { amount: null } }),
      },
    } as unknown as PrismaService;

    const configService = {
      get: jest.fn((key: string) => configValues[key]),
    } as unknown as ConfigService;

    const reminderCron = {
      runDebtReminders: jest.fn().mockResolvedValue(2),
    } as unknown as ReminderCronService;

    return {
      service: new AdminService(prisma, configService, reminderCron),
      prisma,
      reminderCron,
    };
  }

  it('probes live OCR service health across success, non-200, and network error', async () => {
    const { service } = makeService({
      OCR_MOCK: 'false',
      OCR_SERVICE_URL: 'http://ocr.local:8000/',
      SMTP_HOST: 'smtp.example.com',
      VAPID_PUBLIC_KEY: 'pub',
      VAPID_PRIVATE_KEY: 'priv',
    });

    global.fetch = jest.fn().mockResolvedValueOnce({
      ok: true,
      json: async () => ({ mock: false, modelLoaded: true }),
    }) as unknown as typeof fetch;
    const okOverview = await service.getOverview();
    expect(okOverview.health.ocr).toEqual({
      ok: true,
      mock: false,
      modelLoaded: true,
    });
    expect(okOverview.health.smtpConfigured).toBe(true);
    expect(okOverview.health.webPushConfigured).toBe(true);

    global.fetch = jest
      .fn()
      .mockResolvedValueOnce({ ok: false }) as unknown as typeof fetch;
    const badStatus = await service.getOverview();
    expect(badStatus.health.ocr).toEqual({
      ok: false,
      mock: false,
      modelLoaded: false,
    });

    global.fetch = jest
      .fn()
      .mockRejectedValueOnce(new Error('ECONNREFUSED')) as unknown as typeof fetch;
    const netErr = await service.getOverview();
    expect(netErr.health.ocr).toEqual({
      ok: false,
      mock: false,
      modelLoaded: false,
    });
  });

  it('blocks demoting or suspending the last remaining active admin', async () => {
    const { service, prisma } = makeService({ OCR_MOCK: 'true' });
    (prisma.user.findUnique as jest.Mock).mockResolvedValue({
      id: 'u-target',
      systemRole: SystemRole.ADMIN,
      isSuspended: false,
    });
    (prisma.user.count as jest.Mock).mockResolvedValue(1);

    await expect(
      service.updateUserSystemRole('u-caller', 'u-target', {
        systemRole: SystemRole.USER,
      }),
    ).rejects.toBeInstanceOf(BadRequestException);

    await expect(
      service.updateUserSuspend('u-caller', 'u-target', {
        isSuspended: true,
      }),
    ).rejects.toBeInstanceOf(BadRequestException);
  });

  it('returns plural count message when triggerDebtReminders sends reminders', async () => {
    const { service } = makeService({ OCR_MOCK: 'true' });
    const res = await service.triggerDebtReminders();
    expect(res.sentCount).toBe(2);
    expect(res.message).toContain('2 pengingat utang');
  });
});
