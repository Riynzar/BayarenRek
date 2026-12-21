import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Prisma } from '@prisma/client';
import * as webPush from 'web-push';
import { PrismaService } from '../prisma/prisma.service';

export interface PushPayload {
  title: string;
  body: string;
  url: string;
}

// Service kirim notifikasi browser Web Push pakai kunci VAPID
/**
 * Env-driven Web Push dispatcher using VAPID keys.
 * Automatically removes stale subscriptions that return HTTP 404 or 410.
 */
@Injectable()
export class WebPushService {
  private readonly logger = new Logger(WebPushService.name);
  private readonly configured: boolean;

  // Load dan pasang konfigurasi kunci VAPID Web Push dari env
  constructor(
    private readonly configService: ConfigService,
    private readonly prisma: PrismaService,
  ) {
    const publicKey = (
      this.configService.get<string>('VAPID_PUBLIC_KEY') || ''
    ).trim();
    const privateKey = (
      this.configService.get<string>('VAPID_PRIVATE_KEY') || ''
    ).trim();
    const subject = (
      this.configService.get<string>('VAPID_SUBJECT') ||
      'mailto:admin@bayarenrek.local'
    ).trim();

    if (
      publicKey &&
      privateKey &&
      !publicKey.startsWith('replace-with-') &&
      !privateKey.startsWith('replace-with-')
    ) {
      try {
        webPush.setVapidDetails(subject, publicKey, privateKey);
        this.configured = true;
      } catch (err) {
        this.logger.warn(
          `Invalid VAPID configuration: ${(err as Error)?.message}`,
        );
        this.configured = false;
      }
    } else {
      this.configured = false;
    }
  }

  // Kirim Web Push ke browser user & bersihkan subscription basi (404/410)
  async sendToUser(
    userId: string,
    subscription: unknown,
    payload: PushPayload,
  ): Promise<boolean> {
    if (!this.configured || !subscription || typeof subscription !== 'object') {
      return false;
    }

    try {
      await webPush.sendNotification(
        subscription as webPush.PushSubscription,
        JSON.stringify(payload),
      );
      return true;
    } catch (err) {
      const statusCode = (err as { statusCode?: number })?.statusCode;
      // 404/410 indicates the browser subscription has expired or was revoked.
      if (statusCode === 404 || statusCode === 410) {
        await this.prisma.user
          .update({
            where: { id: userId },
            data: { pushSubscription: Prisma.DbNull },
          })
          .catch(() => undefined);
        this.logger.log(
          `Cleared stale push subscription (${statusCode}) for user ${userId}`,
        );
      } else {
        this.logger.warn(
          `Web push failed for user ${userId}: ${(err as Error)?.message ?? 'unknown error'}`,
        );
      }
      return false;
    }
  }
}
