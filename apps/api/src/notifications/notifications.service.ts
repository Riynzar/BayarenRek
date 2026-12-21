import {
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { NotificationType, Prisma } from '@prisma/client';
import { buildPaginationMeta } from '../common/utils/pagination.util';
import { PrismaService } from '../prisma/prisma.service';
import { ListNotificationsQueryDto } from './dto/list-notifications-query.dto';
import { SavePushSubscriptionDto } from './dto/save-push-subscription.dto';
import { MailService } from './mail.service';
import { WebPushService } from './web-push.service';

export interface NotifyUserParams {
  userId: string;
  type: NotificationType;
  title: string;
  message: string;
  linkUrl: string;
  sendEmail?: boolean;
  emailSubject?: string;
}

@Injectable()
export class NotificationsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly mailService: MailService,
    private readonly webPushService: WebPushService,
  ) {}

  /**
   * Dispatches a notification across all 3 channels:
   * 1. Persists in-app Notification row
   * 2. Best-effort Web Push (if user subscribed)
   * 3. Best-effort Email (if sendEmail === true)
   */
  async notifyUser(params: NotifyUserParams): Promise<void> {
    try {
      const [user] = await Promise.all([
        this.prisma.user.findUnique({
          where: { id: params.userId },
          select: { id: true, email: true, name: true, pushSubscription: true },
        }),
        this.prisma.notification.create({
          data: {
            userId: params.userId,
            type: params.type,
            title: params.title,
            message: params.message,
            linkUrl: params.linkUrl,
          },
        }),
      ]);

      if (!user) return;

      const jobs: Array<Promise<unknown>> = [];

      if (user.pushSubscription) {
        jobs.push(
          this.webPushService.sendToUser(user.id, user.pushSubscription, {
            title: `BayarenRek! — ${params.title}`,
            body: params.message,
            url: params.linkUrl,
          }),
        );
      }

      if (params.sendEmail && user.email) {
        jobs.push(
          this.mailService.sendMail({
            to: user.email,
            subject: params.emailSubject ?? `BayarenRek! — ${params.title}`,
            text: `${params.message}\n\nBuka BayarenRek! untuk detail lengkapnya.`,
          }),
        );
      }

      if (jobs.length > 0) {
        await Promise.allSettled(jobs);
      }
    } catch {
      // Best-effort guarantee: notification delivery failure never breaks primary business actions.
    }
  }

  async listNotifications(userId: string, query: ListNotificationsQueryDto) {
    const page = query.page ?? 1;
    const limit = query.limit ?? 10;

    const where: Prisma.NotificationWhereInput = {
      userId,
      ...(query.type ? { type: query.type } : {}),
      ...(query.isRead !== undefined
        ? { isRead: query.isRead === 'true' }
        : {}),
    };

    const [total, unreadCount, items] = await Promise.all([
      this.prisma.notification.count({ where }),
      this.prisma.notification.count({ where: { userId, isRead: false } }),
      this.prisma.notification.findMany({
        where,
        orderBy: { createdAt: 'desc' },
        skip: (page - 1) * limit,
        take: limit,
      }),
    ]);

    return {
      data: items,
      unreadCount,
      meta: buildPaginationMeta(page, limit, total),
    };
  }

  async markRead(userId: string, notificationId: string) {
    const existing = await this.prisma.notification.findUnique({
      where: { id: notificationId },
    });
    if (!existing) {
      throw new NotFoundException('Notifikasi tidak ditemukan.');
    }
    if (existing.userId !== userId) {
      throw new ForbiddenException(
        'Kamu tidak berhak mengubah notifikasi pengguna lain.',
      );
    }

    const updated = await this.prisma.notification.update({
      where: { id: notificationId },
      data: { isRead: true },
    });
    return { notification: updated };
  }

  async markAllRead(userId: string) {
    const result = await this.prisma.notification.updateMany({
      where: { userId, isRead: false },
      data: { isRead: true },
    });
    return { updatedCount: result.count };
  }

  async savePushSubscription(userId: string, dto: SavePushSubscriptionDto) {
    await this.prisma.user.update({
      where: { id: userId },
      data: {
        pushSubscription: {
          endpoint: dto.endpoint,
          keys: {
            p256dh: dto.keys.p256dh,
            auth: dto.keys.auth,
          },
        },
      },
    });
    return { subscribed: true };
  }

  async deletePushSubscription(userId: string) {
    await this.prisma.user.update({
      where: { id: userId },
      data: { pushSubscription: Prisma.DbNull },
    });
    return { subscribed: false };
  }
}
