import { Injectable, NotFoundException } from '@nestjs/common';
import { EventStatus, Prisma, SettlementStatus } from '@prisma/client';
import { computeEventBalances } from '../common/finance/balance.util';
import { PrismaService } from '../prisma/prisma.service';

type PrismaLike = PrismaService | Prisma.TransactionClient;

@Injectable()
export class EventBalanceService {
  constructor(private readonly prisma: PrismaService) {}

  // Hitung saldo bersih tiap anggota dan rekomendasi transfer minimal
  async getEventBalances(eventId: string) {
    const event = await this.prisma.event.findUnique({
      where: { id: eventId },
      include: {
        group: {
          include: {
            members: {
              orderBy: [{ role: 'asc' }, { joinedAt: 'asc' }],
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
          select: {
            id: true,
            paidById: true,
            totalAmount: true,
            shares: {
              select: { userId: true, amountOwed: true },
            },
          },
        },
        settlements: {
          orderBy: { createdAt: 'desc' },
          include: {
            fromUser: {
              select: { id: true, name: true, username: true, avatarPath: true },
            },
            toUser: {
              select: { id: true, name: true, username: true, avatarPath: true },
            },
            offsetRefEvent: {
              select: { id: true, title: true },
            },
          },
        },
      },
    });

    if (!event) {
      throw new NotFoundException('Event tidak ditemukan.');
    }

    // Include any historical user who participated in expenses/settlements even if later removed.
    const memberMap = new Map(
      event.group.members.map((m) => [m.user.id, m.user]),
    );
    const members = Array.from(memberMap.values());

    const confirmedSettlements = event.settlements.filter(
      (s) => s.status === SettlementStatus.CONFIRMED,
    );

    const summary = computeEventBalances(
      members,
      event.expenses,
      confirmedSettlements,
    );

    const transfers = summary.transfers.map((t) => ({
      fromUserId: t.fromUserId,
      toUserId: t.toUserId,
      amount: t.amount,
      fromUser: memberMap.get(t.fromUserId) ?? null,
      toUser: memberMap.get(t.toUserId) ?? null,
    }));

    return {
      eventId: event.id,
      status: event.status,
      isSettled: summary.isSettled,
      totalExpenseAmount: event.expenses.reduce(
        (sum, e) => sum + e.totalAmount,
        0,
      ),
      balances: summary.balances,
      transfers,
      settlements: event.settlements,
    };
  }

  // Evaluasi ulang status event (OPEN/SETTLED) berdasarkan saldo terkini
  /**
   * Re-evaluates whether an event should be OPEN or SETTLED and persists
   * the transition inside the active Prisma client/transaction.
   * Spec rule: SETTLED iff >= 1 expense AND all net balances are 0.
   */
  async reEvaluateEventStatus(
    tx: PrismaLike,
    eventId: string,
  ): Promise<EventStatus> {
    const event = await tx.event.findUnique({
      where: { id: eventId },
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
          select: {
            paidById: true,
            totalAmount: true,
            shares: { select: { userId: true, amountOwed: true } },
          },
        },
        settlements: {
          where: { status: SettlementStatus.CONFIRMED },
          select: { fromUserId: true, toUserId: true, amount: true },
        },
      },
    });

    if (!event) {
      throw new NotFoundException('Event tidak ditemukan.');
    }

    const members = event.group.members.map((m) => m.user);
    const summary = computeEventBalances(
      members,
      event.expenses,
      event.settlements,
    );

    const nextStatus = summary.isSettled
      ? EventStatus.SETTLED
      : EventStatus.OPEN;

    if (event.status !== nextStatus) {
      await tx.event.update({
        where: { id: eventId },
        data: { status: nextStatus },
      });
    }

    return nextStatus;
  }
}
