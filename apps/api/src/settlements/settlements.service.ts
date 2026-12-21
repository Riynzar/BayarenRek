import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import {
  NotificationType,
  SettlementMethod,
  SettlementStatus,
} from '@prisma/client';
import { computeEventBalances } from '../common/finance/balance.util';
import {
  computeMaxPayableAmount,
  validateOffsetAmounts,
} from '../common/finance/settlement-limit.util';
import {
  safeDeleteAbsoluteFile,
  safeDeleteRelativeUpload,
  validateSavedImageOrDelete,
} from '../common/uploads/file-validation.util';
import { EventBalanceService } from '../events/event-balance.service';
import { NotificationsService } from '../notifications/notifications.service';
import { PrismaService } from '../prisma/prisma.service';
import { CreateOffsetSettlementDto } from './dto/create-offset-settlement.dto';
import { CreateTransferSettlementDto } from './dto/create-transfer-settlement.dto';

const SETTLEMENT_INCLUDE = {
  fromUser: {
    select: { id: true, name: true, username: true, avatarPath: true },
  },
  toUser: {
    select: { id: true, name: true, username: true, avatarPath: true },
  },
  event: {
    select: { id: true, title: true, groupId: true },
  },
  offsetRefEvent: {
    select: { id: true, title: true },
  },
} as const;

@Injectable()
export class SettlementsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly eventBalanceService: EventBalanceService,
    private readonly notificationsService: NotificationsService,
  ) {}

  // Muat anggota, saldo bersih, dan pelunasan tertunda pada suatu event
  private async loadEventNetAndPending(eventId: string) {
    const event = await this.prisma.event.findUnique({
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
      },
    });

    if (!event) {
      throw new NotFoundException('Event tidak ditemukan.');
    }

    const members = event.group.members.map((m) => m.user);
    const memberIds = new Set(members.map((m) => m.id));
    const confirmed = event.settlements.filter(
      (s) => s.status === SettlementStatus.CONFIRMED,
    );
    const pending = event.settlements.filter(
      (s) => s.status === SettlementStatus.PENDING_CONFIRMATION,
    );

    const summary = computeEventBalances(members, event.expenses, confirmed);
    const netByUser = new Map(summary.balances.map((b) => [b.user.id, b.net]));

    return { event, memberIds, netByUser, pending };
  }

  // Buat pengajuan pelunasan TRANSFER dengan validasi batas utang dan bukti
  async createTransfer(
    eventId: string,
    callerId: string,
    dto: CreateTransferSettlementDto,
    proofFile?: Express.Multer.File,
  ) {
    let proofPath: string | null = null;
    try {
      if (proofFile) {
        proofPath = validateSavedImageOrDelete(proofFile, 'proofs');
      }

      if (dto.toUserId === callerId) {
        throw new BadRequestException(
          'Tidak bisa membuat pelunasan ke diri sendiri.',
        );
      }

      const { memberIds, netByUser, pending } =
        await this.loadEventNetAndPending(eventId);

      if (!memberIds.has(dto.toUserId)) {
        throw new BadRequestException(
          'Penerima pembayaran bukan anggota grup event ini.',
        );
      }

      const maxPayable = computeMaxPayableAmount(
        netByUser,
        pending,
        callerId,
        dto.toUserId,
      );

      if (dto.amount > maxPayable) {
        throw new BadRequestException(
          `Nominal pelunasan melebihi sisa utang yang tersedia ke penerima ini (maksimal Rp${maxPayable.toLocaleString('id-ID')}).`,
        );
      }

      const settlement = await this.prisma.settlement.create({
        data: {
          eventId,
          fromUserId: callerId,
          toUserId: dto.toUserId,
          amount: dto.amount,
          method: SettlementMethod.TRANSFER,
          status: SettlementStatus.PENDING_CONFIRMATION,
          proofPath,
          note: dto.note ?? null,
          createdById: callerId,
        },
        include: SETTLEMENT_INCLUDE,
      });

      await this.notificationsService.notifyUser({
        userId: dto.toUserId,
        type: NotificationType.SETTLEMENT,
        title: 'Konfirmasi Pembayaran',
        message: `${settlement.fromUser.name} mengirim pembayaran Rp${dto.amount.toLocaleString('id-ID')} di ${settlement.event.title}. Cek & konfirmasi yuk, rek!`,
        linkUrl: '/debts',
        sendEmail: true,
      });

      return { settlement };
    } catch (err) {
      if (proofPath) {
        safeDeleteRelativeUpload(proofPath);
      } else if (proofFile?.path) {
        safeDeleteAbsoluteFile(proofFile.path);
      }
      throw err;
    }
  }

  // Buat transaksi OFFSET berpasangan secara atomik untuk dua event
  async createOffset(callerId: string, dto: CreateOffsetSettlementDto) {
    if (dto.sourceEventId === dto.targetEventId) {
      throw new BadRequestException(
        'Event asal dan event tujuan offset harus berbeda.',
      );
    }
    if (dto.counterpartyUserId === callerId) {
      throw new BadRequestException(
        'Tidak bisa melakukan offset dengan diri sendiri.',
      );
    }

    const [source, target] = await Promise.all([
      this.loadEventNetAndPending(dto.sourceEventId),
      this.loadEventNetAndPending(dto.targetEventId),
    ]);

    if (!source.memberIds.has(callerId) || !target.memberIds.has(callerId)) {
      throw new ForbiddenException(
        'Kamu harus menjadi anggota grup pada kedua event untuk mengajukan offset.',
      );
    }

    if (
      !source.memberIds.has(dto.counterpartyUserId) ||
      !target.memberIds.has(dto.counterpartyUserId)
    ) {
      throw new BadRequestException(
        'Lawan transaksi harus merupakan anggota pada kedua event tersebut.',
      );
    }

    // In sourceEventId: caller owes counterparty. In targetEventId: counterparty owes caller.
    const sourceMaxPayable = computeMaxPayableAmount(
      source.netByUser,
      source.pending,
      callerId,
      dto.counterpartyUserId,
    );
    const targetMaxPayable = computeMaxPayableAmount(
      target.netByUser,
      target.pending,
      dto.counterpartyUserId,
      callerId,
    );

    validateOffsetAmounts(sourceMaxPayable, targetMaxPayable, dto.amount);

    // Create both paired OFFSET records and cross-link offsetPairId atomically in one transaction.
    const result = await this.prisma.$transaction(async (tx) => {
      const sourceRecord = await tx.settlement.create({
        data: {
          eventId: dto.sourceEventId,
          fromUserId: callerId,
          toUserId: dto.counterpartyUserId,
          amount: dto.amount,
          method: SettlementMethod.OFFSET,
          status: SettlementStatus.PENDING_CONFIRMATION,
          offsetRefEventId: dto.targetEventId,
          note: dto.note ?? null,
          createdById: callerId,
        },
      });

      const targetRecord = await tx.settlement.create({
        data: {
          eventId: dto.targetEventId,
          fromUserId: dto.counterpartyUserId,
          toUserId: callerId,
          amount: dto.amount,
          method: SettlementMethod.OFFSET,
          status: SettlementStatus.PENDING_CONFIRMATION,
          offsetRefEventId: dto.sourceEventId,
          offsetPairId: sourceRecord.id,
          note: dto.note ?? null,
          createdById: callerId,
        },
        include: SETTLEMENT_INCLUDE,
      });

      const linkedSource = await tx.settlement.update({
        where: { id: sourceRecord.id },
        data: { offsetPairId: targetRecord.id },
        include: SETTLEMENT_INCLUDE,
      });

      return { sourceSettlement: linkedSource, targetSettlement: targetRecord };
    });

    await this.notificationsService.notifyUser({
      userId: dto.counterpartyUserId,
      type: NotificationType.SETTLEMENT,
      title: 'Pengajuan Offset Sisa Utang',
      message: `${result.sourceSettlement.fromUser.name} mengajukan potong utang (Offset) sebesar Rp${dto.amount.toLocaleString('id-ID')}. Cek & konfirmasi sek, rek!`,
      linkUrl: '/debts',
      sendEmail: true,
    });

    return result;
  }

  // Validasi status pending dan pihak yang berhak merespons pelunasan
  private assertCanRespondToSettlement(
    settlement: {
      method: SettlementMethod;
      status: SettlementStatus;
      fromUserId: string;
      toUserId: string;
      createdById: string;
    },
    callerId: string,
  ) {
    if (settlement.status !== SettlementStatus.PENDING_CONFIRMATION) {
      throw new BadRequestException(
        'Pelunasan ini sudah diproses dan tidak bisa diubah lagi.',
      );
    }

    if (settlement.method === SettlementMethod.TRANSFER) {
      if (settlement.toUserId !== callerId) {
        throw new ForbiddenException(
          'Hanya penerima pembayaran yang bisa mengonfirmasi atau menolak pelunasan ini.',
        );
      }
      return;
    }

    // OFFSET: only the counterparty (not the proposer) may confirm/reject via either paired record.
    const isParticipant =
      settlement.fromUserId === callerId || settlement.toUserId === callerId;
    if (!isParticipant || settlement.createdById === callerId) {
      throw new ForbiddenException(
        'Hanya pihak lawan transaksi yang bisa mengonfirmasi atau menolak pengajuan offset ini.',
      );
    }
  }

  // Konfirmasi pelunasan (dan pasangan OFFSET) lalu evaluasi status event
  async confirmSettlement(settlementId: string, callerId: string) {
    const settlement = await this.prisma.settlement.findUnique({
      where: { id: settlementId },
      include: { offsetPair: true },
    });
    if (!settlement) {
      throw new NotFoundException('Data pelunasan tidak ditemukan.');
    }

    this.assertCanRespondToSettlement(settlement, callerId);

    const now = new Date();

    const updated = await this.prisma.$transaction(async (tx) => {
      if (
        settlement.method === SettlementMethod.OFFSET &&
        settlement.offsetPairId &&
        settlement.offsetPair
      ) {
        const first = await tx.settlement.update({
          where: { id: settlement.id },
          data: { status: SettlementStatus.CONFIRMED, confirmedAt: now },
          include: SETTLEMENT_INCLUDE,
        });
        const second = await tx.settlement.update({
          where: { id: settlement.offsetPairId },
          data: { status: SettlementStatus.CONFIRMED, confirmedAt: now },
          include: SETTLEMENT_INCLUDE,
        });

        const firstEventStatus =
          await this.eventBalanceService.reEvaluateEventStatus(
            tx,
            first.eventId,
          );
        const secondEventStatus =
          await this.eventBalanceService.reEvaluateEventStatus(
            tx,
            second.eventId,
          );

        return {
          settlement: first,
          pairedSettlement: second,
          eventStatuses: {
            [first.eventId]: firstEventStatus,
            [second.eventId]: secondEventStatus,
          },
        };
      }

      const confirmed = await tx.settlement.update({
        where: { id: settlement.id },
        data: { status: SettlementStatus.CONFIRMED, confirmedAt: now },
        include: SETTLEMENT_INCLUDE,
      });

      const eventStatus = await this.eventBalanceService.reEvaluateEventStatus(
        tx,
        confirmed.eventId,
      );

      return {
        settlement: confirmed,
        pairedSettlement: null,
        eventStatuses: { [confirmed.eventId]: eventStatus },
      };
    });

    const confirmerName =
      updated.settlement.toUserId === callerId
        ? updated.settlement.toUser.name
        : updated.settlement.fromUser.name;

    await this.notificationsService.notifyUser({
      userId: settlement.createdById,
      type: NotificationType.SETTLEMENT,
      title: 'Pelunasan LUNAS!',
      message: `Asyik! ${confirmerName} mengonfirmasi pelunasan Rp${settlement.amount.toLocaleString('id-ID')}. Beres rek!`,
      linkUrl: `/events/${settlement.eventId}`,
      sendEmail: true,
    });

    return updated;
  }

  // Tolak pelunasan (dan pasangan OFFSET) lalu kirim notifikasi ke pengaju
  async rejectSettlement(settlementId: string, callerId: string) {
    const settlement = await this.prisma.settlement.findUnique({
      where: { id: settlementId },
      include: { offsetPair: true },
    });
    if (!settlement) {
      throw new NotFoundException('Data pelunasan tidak ditemukan.');
    }

    this.assertCanRespondToSettlement(settlement, callerId);

    const result = await this.prisma.$transaction(async (tx) => {
      if (
        settlement.method === SettlementMethod.OFFSET &&
        settlement.offsetPairId
      ) {
        const first = await tx.settlement.update({
          where: { id: settlement.id },
          data: { status: SettlementStatus.REJECTED },
          include: SETTLEMENT_INCLUDE,
        });
        const second = await tx.settlement.update({
          where: { id: settlement.offsetPairId },
          data: { status: SettlementStatus.REJECTED },
          include: SETTLEMENT_INCLUDE,
        });
        return { settlement: first, pairedSettlement: second };
      }

      const rejected = await tx.settlement.update({
        where: { id: settlement.id },
        data: { status: SettlementStatus.REJECTED },
        include: SETTLEMENT_INCLUDE,
      });
      return { settlement: rejected, pairedSettlement: null };
    });

    const rejectorName =
      result.settlement.toUserId === callerId
        ? result.settlement.toUser.name
        : result.settlement.fromUser.name;

    await this.notificationsService.notifyUser({
      userId: settlement.createdById,
      type: NotificationType.SETTLEMENT,
      title: 'Pelunasan Ditolak',
      message: `${rejectorName} menolak pengajuan pelunasan Rp${settlement.amount.toLocaleString('id-ID')}. Coba cek ulang detail pembayarannya ya.`,
      linkUrl: '/debts',
      sendEmail: true,
    });

    return result;
  }

  // Batalkan pelunasan tertunda beserta pasangan OFFSET dan file buktinya
  async cancelSettlement(settlementId: string, callerId: string) {
    const settlement = await this.prisma.settlement.findUnique({
      where: { id: settlementId },
    });
    if (!settlement) {
      throw new NotFoundException('Data pelunasan tidak ditemukan.');
    }

    if (settlement.status !== SettlementStatus.PENDING_CONFIRMATION) {
      throw new BadRequestException(
        'Hanya pelunasan yang masih menunggu konfirmasi yang bisa dibatalkan.',
      );
    }

    if (settlement.createdById !== callerId) {
      throw new ForbiddenException(
        'Hanya pembuat pengajuan pelunasan yang bisa membatalkannya.',
      );
    }

    await this.prisma.$transaction(async (tx) => {
      if (settlement.offsetPairId) {
        // Clear symmetric FK links first, then remove both paired pending offset records.
        await tx.settlement.updateMany({
          where: { id: { in: [settlement.id, settlement.offsetPairId] } },
          data: { offsetPairId: null },
        });
        await tx.settlement.deleteMany({
          where: { id: { in: [settlement.id, settlement.offsetPairId] } },
        });
      } else {
        await tx.settlement.delete({ where: { id: settlement.id } });
      }
    });

    if (settlement.proofPath) {
      safeDeleteRelativeUpload(settlement.proofPath);
    }

    return { message: 'Pengajuan pelunasan berhasil dibatalkan.' };
  }
}
