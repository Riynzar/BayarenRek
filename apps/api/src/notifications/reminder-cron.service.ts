import { Injectable, Logger } from '@nestjs/common';
import { Cron } from '@nestjs/schedule';
import {
  EventStatus,
  NotificationType,
  SettlementStatus,
} from '@prisma/client';
import { computeEventBalances } from '../common/finance/balance.util';
import { PrismaService } from '../prisma/prisma.service';
import { NotificationsService } from './notifications.service';

const MS_PER_DAY = 24 * 60 * 60 * 1000;

// Format tanggal YYYY-MM-DD zona WIB (UTC+7) buat cek duplikat harian
function formatJakartaDateKey(date: Date): string {
  // Format YYYY-MM-DD in Asia/Jakarta (UTC+7) so duplicate checks align with cron schedule.
  const shifted = new Date(date.getTime() + 7 * 60 * 60 * 1000);
  return shifted.toISOString().slice(0, 10);
}

// Service cron job pengingat utang santai setiap kelipatan 3 hari
@Injectable()
export class ReminderCronService {
  private readonly logger = new Logger(ReminderCronService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly notificationsService: NotificationsService,
  ) {}

  // Jadwal cron otomatis tiap jam 09:00 WIB untuk scan utang
  @Cron('0 9 * * *', { timeZone: 'Asia/Jakarta' })
  async handleDailyDebtReminders(): Promise<number> {
    return this.runDebtReminders(new Date());
  }

  // Scan event OPEN, cek umur utang kelipatan 3 hari, & kirim pengingat
  /**
   * Scans OPEN events for unpaid debts whose age is a positive multiple of 3 days
   * (3, 6, 9, ...), skipping pairs with a PENDING_CONFIRMATION settlement and
   * preventing duplicate emails on the same Jakarta calendar day via ReminderLog.
   */
  async runDebtReminders(now: Date = new Date()): Promise<number> {
    const openEvents = await this.prisma.event.findMany({
      where: { status: EventStatus.OPEN },
      include: {
        group: {
          include: {
            members: {
              include: {
                user: {
                  select: {
                    id: true,
                    name: true,
                    username: true,
                    avatarPath: true,
                  },
                },
              },
            },
          },
        },
        expenses: {
          orderBy: { createdAt: 'asc' },
          select: {
            id: true,
            paidById: true,
            totalAmount: true,
            createdAt: true,
            shares: { select: { userId: true, amountOwed: true } },
          },
        },
        settlements: {
          where: {
            status: {
              in: [
                SettlementStatus.CONFIRMED,
                SettlementStatus.PENDING_CONFIRMATION,
              ],
            },
          },
          select: {
            fromUserId: true,
            toUserId: true,
            amount: true,
            status: true,
          },
        },
        reminderLogs: true,
      },
    });

    const todayKey = formatJakartaDateKey(now);
    let remindersSent = 0;

    for (const ev of openEvents) {
      const members = ev.group.members.map((m) => m.user);
      const memberById = new Map(members.map((m) => [m.id, m]));
      const confirmed = ev.settlements.filter(
        (s) => s.status === SettlementStatus.CONFIRMED,
      );
      const pending = ev.settlements.filter(
        (s) => s.status === SettlementStatus.PENDING_CONFIRMATION,
      );

      const summary = computeEventBalances(members, ev.expenses, confirmed);

      for (const transfer of summary.transfers) {
        const debtorId = transfer.fromUserId;
        const creditorId = transfer.toUserId;
        const creditor = memberById.get(creditorId);
        if (!creditor) continue;

        // Skip if debtor already has a PENDING_CONFIRMATION settlement toward creditor in this event.
        const hasPending = pending.some(
          (p) => p.fromUserId === debtorId && p.toUserId === creditorId,
        );
        if (hasPending) {
          continue;
        }

        // Debt age = days since the oldest unsettled expense share involving this pair (or debtor's oldest share).
        const directPairExpenses = ev.expenses.filter(
          (e) =>
            e.paidById === creditorId &&
            e.shares.some((s) => s.userId === debtorId && s.amountOwed > 0),
        );
        const debtorExpenses =
          directPairExpenses.length > 0
            ? directPairExpenses
            : ev.expenses.filter((e) =>
                e.shares.some((s) => s.userId === debtorId && s.amountOwed > 0),
              );

        if (debtorExpenses.length === 0) {
          continue;
        }

        const oldestDate = debtorExpenses[0].createdAt;
        const debtAgeDays = Math.floor(
          (now.getTime() - oldestDate.getTime()) / MS_PER_DAY,
        );

        if (debtAgeDays <= 0 || debtAgeDays % 3 !== 0) {
          continue;
        }

        // Prevent duplicate reminder on the same day using ReminderLog.
        const existingLog = ev.reminderLogs.find(
          (l) => l.fromUserId === debtorId && l.toUserId === creditorId,
        );
        if (
          existingLog &&
          formatJakartaDateKey(existingLog.lastRemindedAt) === todayKey
        ) {
          continue;
        }

        const formattedAmount = `Rp${transfer.amount.toLocaleString('id-ID')}`;
        const playfulMessage = `Rek, utangmu ke ${creditor.name} ${formattedAmount} di ${ev.title} sudah ${debtAgeDays} hari nih. Bayaren yuk!`;

        await this.prisma.reminderLog.upsert({
          where: {
            eventId_fromUserId_toUserId: {
              eventId: ev.id,
              fromUserId: debtorId,
              toUserId: creditorId,
            },
          },
          update: { lastRemindedAt: now },
          create: {
            eventId: ev.id,
            fromUserId: debtorId,
            toUserId: creditorId,
            lastRemindedAt: now,
          },
        });

        await this.notificationsService.notifyUser({
          userId: debtorId,
          type: NotificationType.REMINDER,
          title: 'Pengingat Santai',
          message: playfulMessage,
          linkUrl: `/events/${ev.id}`,
          sendEmail: true,
          emailSubject: `BayarenRek!: Pengingat utang ${formattedAmount} ke ${creditor.name}`,
        });

        remindersSent++;
      }
    }

    if (remindersSent > 0) {
      this.logger.log(`Sent ${remindersSent} playful debt reminder(s).`);
    }
    return remindersSent;
  }
}
