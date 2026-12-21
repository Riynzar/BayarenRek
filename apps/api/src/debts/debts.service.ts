import { Injectable } from '@nestjs/common';
import { SettlementMethod, SettlementStatus } from '@prisma/client';
import {
  BalanceUserInfo,
  computeEventBalances,
} from '../common/finance/balance.util';
import { computeMaxPayableAmount } from '../common/finance/settlement-limit.util';
import { PrismaService } from '../prisma/prisma.service';

export interface DebtOriginItem {
  direction: 'I_OWE' | 'OWED_TO_ME';
  groupId: string;
  groupName: string;
  eventId: string;
  eventTitle: string;
  eventDate: Date;
  amount: number;
  remainingAmount: number;
}

export interface PersonDebtSummary {
  user: BalanceUserInfo;
  totalIOwe: number;
  totalOwedToMe: number;
  netWithPerson: number;
  canOffset: boolean;
  maxOffsetAmount: number;
  items: DebtOriginItem[];
}

@Injectable()
export class DebtsService {
  constructor(private readonly prisma: PrismaService) {}

  // Agregasi utang-piutang per orang lintas event beserta peluang offset
  async getMyDebts(callerId: string) {
    const events = await this.prisma.event.findMany({
      where: {
        group: {
          members: { some: { userId: callerId } },
        },
      },
      orderBy: { eventDate: 'desc' },
      include: {
        group: {
          select: {
            id: true,
            name: true,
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
          where: {
            status: {
              in: [
                SettlementStatus.CONFIRMED,
                SettlementStatus.PENDING_CONFIRMATION,
              ],
            },
          },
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

    const personMap = new Map<string, PersonDebtSummary>();
    const pendingIncoming: Array<Record<string, unknown>> = [];
    const pendingOutgoing: Array<Record<string, unknown>> = [];
    const seenOffsetPairs = new Set<string>();

    // Helper inisialisasi ringkasan utang-piutang per orang
    const ensurePerson = (u: BalanceUserInfo): PersonDebtSummary => {
      let entry = personMap.get(u.id);
      if (!entry) {
        entry = {
          user: u,
          totalIOwe: 0,
          totalOwedToMe: 0,
          netWithPerson: 0,
          canOffset: false,
          maxOffsetAmount: 0,
          items: [],
        };
        personMap.set(u.id, entry);
      }
      return entry;
    };

    for (const ev of events) {
      const members = ev.group.members.map((m) => m.user);
      const memberById = new Map(members.map((m) => [m.id, m]));

      const confirmed = ev.settlements.filter(
        (s) => s.status === SettlementStatus.CONFIRMED,
      );
      const pending = ev.settlements.filter(
        (s) => s.status === SettlementStatus.PENDING_CONFIRMATION,
      );

      const summary = computeEventBalances(members, ev.expenses, confirmed);
      const netByUser = new Map(summary.balances.map((b) => [b.user.id, b.net]));

      // Collect simplified transfers involving the caller for per-person grouping.
      for (const transfer of summary.transfers) {
        if (transfer.fromUserId === callerId) {
          const other = memberById.get(transfer.toUserId);
          if (!other) continue;
          const remaining = computeMaxPayableAmount(
            netByUser,
            pending,
            callerId,
            other.id,
          );
          const entry = ensurePerson(other);
          entry.totalIOwe += transfer.amount;
          entry.items.push({
            direction: 'I_OWE',
            groupId: ev.group.id,
            groupName: ev.group.name,
            eventId: ev.id,
            eventTitle: ev.title,
            eventDate: ev.eventDate,
            amount: transfer.amount,
            remainingAmount: Math.min(transfer.amount, remaining),
          });
        } else if (transfer.toUserId === callerId) {
          const other = memberById.get(transfer.fromUserId);
          if (!other) continue;
          const remaining = computeMaxPayableAmount(
            netByUser,
            pending,
            other.id,
            callerId,
          );
          const entry = ensurePerson(other);
          entry.totalOwedToMe += transfer.amount;
          entry.items.push({
            direction: 'OWED_TO_ME',
            groupId: ev.group.id,
            groupName: ev.group.name,
            eventId: ev.id,
            eventTitle: ev.title,
            eventDate: ev.eventDate,
            amount: transfer.amount,
            remainingAmount: Math.min(transfer.amount, remaining),
          });
        }
      }

      // Collect pending settlements awaiting action (deduplicating paired OFFSET rows).
      for (const p of pending) {
        if (p.fromUserId !== callerId && p.toUserId !== callerId) {
          continue;
        }

        if (p.method === SettlementMethod.OFFSET && p.offsetPairId) {
          const pairKey = [p.id, p.offsetPairId].sort().join(':');
          if (seenOffsetPairs.has(pairKey)) {
            continue;
          }
          seenOffsetPairs.add(pairKey);
        }

        const item = {
          id: p.id,
          eventId: ev.id,
          eventTitle: ev.title,
          groupId: ev.group.id,
          groupName: ev.group.name,
          offsetRefEvent: p.offsetRefEvent,
          fromUser: p.fromUser,
          toUser: p.toUser,
          amount: p.amount,
          method: p.method,
          status: p.status,
          proofPath: p.proofPath,
          note: p.note,
          createdById: p.createdById,
          createdAt: p.createdAt,
        };

        const needsMyConfirmation =
          p.method === SettlementMethod.TRANSFER
            ? p.toUserId === callerId
            : p.createdById !== callerId;

        if (needsMyConfirmation) {
          pendingIncoming.push(item);
        } else if (p.createdById === callerId) {
          pendingOutgoing.push(item);
        }
      }
    }

    let totalIOwe = 0;
    let totalOwedToMe = 0;

    const people: PersonDebtSummary[] = Array.from(personMap.values()).map(
      (person) => {
        totalIOwe += person.totalIOwe;
        totalOwedToMe += person.totalOwedToMe;

        // Compute max single-pair cross-event offset currently available with this person.
        const iOweItems = person.items.filter(
          (i) => i.direction === 'I_OWE' && i.remainingAmount > 0,
        );
        const owedToMeItems = person.items.filter(
          (i) => i.direction === 'OWED_TO_ME' && i.remainingAmount > 0,
        );

        let maxOffsetAmount = 0;
        for (const src of iOweItems) {
          for (const tgt of owedToMeItems) {
            if (src.eventId !== tgt.eventId) {
              maxOffsetAmount = Math.max(
                maxOffsetAmount,
                Math.min(src.remainingAmount, tgt.remainingAmount),
              );
            }
          }
        }

        return {
          ...person,
          netWithPerson: person.totalOwedToMe - person.totalIOwe,
          canOffset: maxOffsetAmount > 0,
          maxOffsetAmount,
        };
      },
    );

    // Sort people with largest absolute open amounts first.
    people.sort(
      (a, b) =>
        b.totalIOwe + b.totalOwedToMe - (a.totalIOwe + a.totalOwedToMe),
    );

    return {
      summary: {
        totalIOwe,
        totalOwedToMe,
        netOverall: totalOwedToMe - totalIOwe,
      },
      people,
      pendingIncoming,
      pendingOutgoing,
    };
  }
}
