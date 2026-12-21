import {
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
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
  ctaLabel?: string;
}

// Service pusat pengiriman notifikasi 3 kanal (in-app, Web Push, email)
@Injectable()
export class NotificationsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly mailService: MailService,
    private readonly webPushService: WebPushService,
    private readonly configService: ConfigService,
  ) {}

  // Gabungkan WEB_ORIGIN + path relatif jadi link lengkap untuk email
  private buildAbsoluteWebUrl(linkUrl: string): string {
    const rawOrigin =
      this.configService.get<string>('WEB_ORIGIN') || 'http://localhost:3000';
    const baseOrigin = rawOrigin.split(',')[0].trim().replace(/\/$/, '');
    const normalizedPath = linkUrl.startsWith('/') ? linkUrl : `/${linkUrl}`;
    return `${baseOrigin}${normalizedPath}`;
  }

  // Tentukan teks tombol CTA email sesuai kategori notifikasi
  private getDefaultCtaLabel(type: NotificationType): string {
    switch (type) {
      case NotificationType.FRIEND:
        return 'Buka Halaman Teman';
      case NotificationType.GROUP:
        return 'Buka Grup / Event';
      case NotificationType.EXPENSE:
        return 'Lihat Detail Pengeluaran';
      case NotificationType.SETTLEMENT:
        return 'Cek Utang & Pelunasan';
      case NotificationType.REMINDER:
        return 'Cek Tagihan Sekarang';
      default:
        return 'Buka BayarenRek!';
    }
  }

  // Escape karakter HTML biar konten dinamis aman di template email
  private escapeHtml(raw: string): string {
    return raw
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  // Kirim notifikasi ke DB in-app, Web Push, & email (best-effort)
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
            title: `BayarenRek!: ${params.title}`,
            body: params.message,
            url: params.linkUrl,
          }),
        );
      }

      if (params.sendEmail && user.email) {
        const actionUrl = this.buildAbsoluteWebUrl(params.linkUrl);
        const ctaLabel =
          params.ctaLabel ?? this.getDefaultCtaLabel(params.type);
        const safeUserName = this.escapeHtml(user.name || 'Rek');
        const safeTitle = this.escapeHtml(params.title);
        const safeMessage = this.escapeHtml(params.message);
        const safeCta = this.escapeHtml(ctaLabel);
        const safeUrl = this.escapeHtml(actionUrl);

        jobs.push(
          this.mailService.sendMail({
            to: user.email,
            subject: params.emailSubject ?? `BayarenRek!: ${params.title}`,
            text: [
              `Halo ${user.name || 'Rek'}!`,
              '',
              params.message,
              '',
              `${ctaLabel}: ${actionUrl}`,
              '(Kalau belum login, kamu akan diarahkan masuk dulu lalu otomatis langsung ke halaman ini.)',
              '',
              'BayarenRek! | Tak Talangi Sek, Tapi Bayaren Rek!',
            ].join('\n'),
            html: `
              <div style="font-family: 'Segoe UI', Arial, sans-serif; max-width: 520px; margin: 0 auto; padding: 24px; background: #FAF9F6; color: #1E293B;">
                <div style="border: 2px solid #1E293B; border-radius: 16px; background: #FFFFFF; padding: 24px; box-shadow: 4px 4px 0 #1E293B;">
                  <div style="display: inline-block; background: #FDE047; border: 2px solid #1E293B; border-radius: 999px; padding: 4px 12px; font-weight: 800; font-size: 13px; margin-bottom: 14px;">
                    BayarenRek!
                  </div>
                  <h2 style="margin: 0 0 8px 0; font-size: 19px; color: #1E293B;">${safeTitle}</h2>
                  <p style="margin: 0 0 10px 0; font-size: 14px; color: #334155;">Halo ${safeUserName},</p>
                  <p style="margin: 0 0 20px 0; font-size: 14px; color: #1E293B; line-height: 1.55;">
                    ${safeMessage}
                  </p>
                  <div style="margin-bottom: 18px;">
                    <a href="${safeUrl}" style="display: inline-block; background: #A3E635; color: #1E293B; text-decoration: none; font-weight: 800; font-size: 14px; padding: 12px 20px; border: 2px solid #1E293B; border-radius: 12px; box-shadow: 3px 3px 0 #1E293B;">
                      ${safeCta} &rarr;
                    </a>
                  </div>
                  <p style="margin: 0 0 6px 0; font-size: 12px; color: #64748B;">
                    Jika kamu belum masuk di browser, klik tombol di atas akan membawamu ke halaman login lalu otomatis langsung ke tujuan.
                  </p>
                  <p style="margin: 0; font-size: 11px; color: #94A3B8; word-break: break-all;">
                    Link langsung: <a href="${safeUrl}" style="color: #475569;">${safeUrl}</a>
                  </p>
                </div>
                <p style="text-align: center; font-size: 12px; color: #64748B; margin-top: 14px;">
                  BayarenRek! &middot; Tak Talangi Sek, Tapi Bayaren Rek!
                </p>
              </div>
            `,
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

  // Ambil list notifikasi terpaginasi beserta jumlah unread badge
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

  // Tandai satu notifikasi terbaca setelah cek kepemilikan user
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

  // Tandai seluruh notifikasi belum terbaca milik user sekaligus
  async markAllRead(userId: string) {
    const result = await this.prisma.notification.updateMany({
      where: { userId, isRead: false },
      data: { isRead: true },
    });
    return { updatedCount: result.count };
  }

  // Simpan payload subscription Web Push browser ke profil user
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

  // Kosongkan data subscription Web Push saat user unsubscribe
  async deletePushSubscription(userId: string) {
    await this.prisma.user.update({
      where: { id: userId },
      data: { pushSubscription: Prisma.DbNull },
    });
    return { subscribed: false };
  }
}
