import { ConfigService } from '@nestjs/config';
import { Prisma } from '@prisma/client';
import * as webPush from 'web-push';
import { WebPushService } from './web-push.service';

jest.mock('web-push', () => ({
  setVapidDetails: jest.fn(),
  sendNotification: jest.fn(),
}));

describe('WebPushService (unit)', () => {
  const validConfig = {
    get: (key: string) => {
      if (key === 'VAPID_PUBLIC_KEY') return 'pub-key-123';
      if (key === 'VAPID_PRIVATE_KEY') return 'priv-key-123';
      if (key === 'VAPID_SUBJECT') return 'mailto:test@bayarenrek.local';
      return undefined;
    },
  } as unknown as ConfigService;

  beforeEach(() => {
    jest.clearAllMocks();
  });

  it('removes stale subscription when push service responds with 410 Gone', async () => {
    const prismaMock = {
      user: { update: jest.fn().mockResolvedValue({}) },
    };
    (webPush.sendNotification as jest.Mock).mockRejectedValue({ statusCode: 410 });

    const service = new WebPushService(validConfig, prismaMock as never);
    const ok = await service.sendToUser(
      'u1',
      { endpoint: 'https://push.example/1', keys: { p256dh: 'a', auth: 'b' } },
      { title: 'BayarenRek!', body: 'Test', url: '/debts' },
    );

    expect(ok).toBe(false);
    expect(prismaMock.user.update).toHaveBeenCalledWith({
      where: { id: 'u1' },
      data: { pushSubscription: Prisma.DbNull },
    });
  });

  it('swallows transient errors without throwing or deleting subscription', async () => {
    const prismaMock = {
      user: { update: jest.fn() },
    };
    (webPush.sendNotification as jest.Mock).mockRejectedValue(
      new Error('network timeout'),
    );

    const service = new WebPushService(validConfig, prismaMock as never);
    const ok = await service.sendToUser(
      'u1',
      { endpoint: 'https://push.example/1', keys: { p256dh: 'a', auth: 'b' } },
      { title: 'BayarenRek!', body: 'Test', url: '/debts' },
    );

    expect(ok).toBe(false);
    expect(prismaMock.user.update).not.toHaveBeenCalled();
  });
});
