import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import {
  EventStatus,
  GroupRole,
  NotificationType,
  Prisma,
  SettlementStatus,
  SplitType,
} from '@prisma/client';
import { computeExpenseSplit } from '../common/finance/money-split.util';
import {
  safeDeleteAbsoluteFile,
  safeDeleteRelativeUpload,
  validateSavedImageOrDelete,
} from '../common/uploads/file-validation.util';
import { buildPaginationMeta } from '../common/utils/pagination.util';
import { EventBalanceService } from '../events/event-balance.service';
import { NotificationsService } from '../notifications/notifications.service';
import { PrismaService } from '../prisma/prisma.service';
import { CreateExpenseDto, ExpenseItemDto } from './dto/create-expense.dto';
import { ListExpensesQueryDto } from './dto/list-expenses-query.dto';
import { UpdateExpenseDto } from './dto/update-expense.dto';

const EXPENSE_INCLUDE = {
  paidBy: {
    select: { id: true, name: true, username: true, avatarPath: true },
  },
  createdBy: {
    select: { id: true, name: true, username: true, avatarPath: true },
  },
  items: true,
  shares: {
    include: {
      user: {
        select: { id: true, name: true, username: true, avatarPath: true },
      },
    },
  },
} as const;

@Injectable()
export class ExpensesService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly eventBalanceService: EventBalanceService,
    private readonly notificationsService: NotificationsService,
  ) {}

  // Ambil himpunan ID semua anggota dalam grup
  private async getGroupMemberIds(groupId: string): Promise<Set<string>> {
    const members = await this.prisma.groupMember.findMany({
      where: { groupId },
      select: { userId: true },
    });
    return new Set(members.map((m) => m.userId));
  }

  // Validasi pembayar dan semua peserta termasuk anggota grup
  private assertAllMembersBelongToGroup(
    memberIds: Set<string>,
    paidById: string,
    splitType: SplitType,
    participantIds?: string[],
    items?: ExpenseItemDto[],
  ) {
    if (!memberIds.has(paidById)) {
      throw new BadRequestException(
        'Pembayar (paidById) harus merupakan anggota grup event ini.',
      );
    }

    if (splitType === SplitType.EQUAL) {
      if (!participantIds || participantIds.length === 0) {
        throw new BadRequestException(
          'Minimal satu peserta harus dipilih untuk bagi rata.',
        );
      }
      for (const uid of participantIds) {
        if (!memberIds.has(uid)) {
          throw new BadRequestException(
            'Semua peserta pembagian harus merupakan anggota grup event ini.',
          );
        }
      }
    } else {
      if (!items || items.length === 0) {
        throw new BadRequestException(
          'Minimal satu item wajib diisi untuk pembagian per item.',
        );
      }
      for (const item of items) {
        for (const uid of item.assignedUserIds ?? []) {
          if (!memberIds.has(uid)) {
            throw new BadRequestException(
              `Pengguna pada item "${item.name}" bukan anggota grup event ini.`,
            );
          }
        }
      }
    }
  }

  // Pastikan event tidak terkunci oleh pelunasan tertunda atau terkonfirmasi
  private async assertEventNotLockedForEdit(eventId: string) {
    const [confirmedCount, pendingCount] = await Promise.all([
      this.prisma.settlement.count({
        where: { eventId, status: SettlementStatus.CONFIRMED },
      }),
      this.prisma.settlement.count({
        where: { eventId, status: SettlementStatus.PENDING_CONFIRMATION },
      }),
    ]);

    if (confirmedCount > 0) {
      throw new ConflictException(
        'Pengeluaran terkunci karena sudah ada pelunasan yang dikonfirmasi di event ini. Tambahkan pengeluaran baru untuk penyesuaian.',
      );
    }

    if (pendingCount > 0) {
      throw new ConflictException(
        'Selesaikan atau batalkan pelunasan yang sedang menunggu konfirmasi terlebih dahulu sebelum mengubah pengeluaran.',
      );
    }
  }

  // Ambil daftar pengeluaran event dengan filter kategori, pembayar, dan cari
  async listEventExpenses(eventId: string, query: ListExpensesQueryDto) {
    const page = query.page ?? 1;
    const limit = query.limit ?? 10;
    const q = (query.q ?? '').trim();

    const where: Prisma.ExpenseWhereInput = {
      eventId,
      ...(query.category ? { category: query.category } : {}),
      ...(query.paidById ? { paidById: query.paidById } : {}),
      ...(q ? { title: { contains: q, mode: 'insensitive' } } : {}),
    };

    const [total, expenses] = await Promise.all([
      this.prisma.expense.count({ where }),
      this.prisma.expense.findMany({
        where,
        orderBy: { createdAt: 'desc' },
        skip: (page - 1) * limit,
        take: limit,
        include: EXPENSE_INCLUDE,
      }),
    ]);

    return {
      data: expenses,
      meta: buildPaginationMeta(page, limit, total),
    };
  }

  // Simpan pengeluaran, hitung split, update status event, dan kirim notifikasi
  async createExpense(
    eventId: string,
    callerId: string,
    dto: CreateExpenseDto,
    receiptFile?: Express.Multer.File,
  ) {
    let receiptPath: string | null = null;
    try {
      if (receiptFile) {
        receiptPath = validateSavedImageOrDelete(receiptFile, 'receipts');
      }

      const event = await this.prisma.event.findUnique({
        where: { id: eventId },
        select: { id: true, groupId: true, status: true },
      });
      if (!event) {
        throw new NotFoundException('Event tidak ditemukan.');
      }

      const memberIds = await this.getGroupMemberIds(event.groupId);
      this.assertAllMembersBelongToGroup(
        memberIds,
        dto.paidById,
        dto.splitType,
        dto.participantIds,
        dto.items,
      );

      const splitResult =
        dto.splitType === SplitType.EQUAL
          ? computeExpenseSplit({
              splitType: SplitType.EQUAL,
              paidById: dto.paidById,
              subtotalAmount: dto.subtotalAmount ?? -1,
              taxAndServiceAmount: dto.taxAndServiceAmount ?? 0,
              discountAmount: dto.discountAmount ?? 0,
              participantIds: dto.participantIds ?? [],
            })
          : computeExpenseSplit({
              splitType: SplitType.ITEMIZED,
              paidById: dto.paidById,
              taxAndServiceAmount: dto.taxAndServiceAmount ?? 0,
              discountAmount: dto.discountAmount ?? 0,
              items: (dto.items ?? []).map((item) => ({
                name: item.name,
                quantity: item.quantity,
                price: item.price,
                assignedUserIds: item.assignedUserIds,
              })),
            });

      const expense = await this.prisma.$transaction(async (tx) => {
        const created = await tx.expense.create({
          data: {
            eventId,
            paidById: dto.paidById,
            createdById: callerId,
            title: dto.title,
            category: dto.category,
            splitType: dto.splitType,
            subtotalAmount: splitResult.subtotalAmount,
            taxAndServiceAmount: splitResult.taxAndServiceAmount,
            discountAmount: splitResult.discountAmount,
            totalAmount: splitResult.totalAmount,
            receiptPath,
            ...(dto.splitType === SplitType.ITEMIZED && dto.items
              ? {
                  items: {
                    create: dto.items.map((item) => ({
                      name: item.name,
                      quantity: item.quantity,
                      price: item.price,
                      assignedUserIds: Array.from(new Set(item.assignedUserIds)),
                    })),
                  },
                }
              : {}),
            shares: {
              create: splitResult.shares.map((s) => ({
                userId: s.userId,
                amountOwed: s.amountOwed,
              })),
            },
          },
          include: EXPENSE_INCLUDE,
        });

        // Re-open SETTLED event whenever a new expense is added, then sync exact status.
        if (event.status === EventStatus.SETTLED) {
          await tx.event.update({
            where: { id: eventId },
            data: { status: EventStatus.OPEN },
          });
        }
        await this.eventBalanceService.reEvaluateEventStatus(tx, eventId);

        return created;
      });

      // Notify every participating member other than the creator (best-effort).
      const shareTargets = expense.shares.filter((s) => s.userId !== callerId);
      await Promise.allSettled(
        shareTargets.map((s) =>
          this.notificationsService.notifyUser({
            userId: s.userId,
            type: NotificationType.EXPENSE,
            title: 'Pengeluaran Baru Dicatat',
            message: `${expense.paidBy.name} nalangi "${expense.title}", jatahmu Rp${s.amountOwed.toLocaleString('id-ID')}.`,
            linkUrl: `/events/${eventId}`,
            sendEmail: true,
          }),
        ),
      );

      return { expense };
    } catch (err) {
      // Never leak uploaded receipts on disk if validation or transaction fails.
      if (receiptPath) {
        safeDeleteRelativeUpload(receiptPath);
      } else if (receiptFile?.path) {
        safeDeleteAbsoluteFile(receiptFile.path);
      }
      throw err;
    }
  }

  // Ambil detail pengeluaran setelah memverifikasi keanggotaan grup
  async getExpense(expenseId: string, callerId: string) {
    const expense = await this.prisma.expense.findUnique({
      where: { id: expenseId },
      include: {
        ...EXPENSE_INCLUDE,
        event: { select: { id: true, groupId: true, title: true } },
      },
    });
    if (!expense) {
      throw new NotFoundException('Pengeluaran tidak ditemukan.');
    }

    const membership = await this.prisma.groupMember.findUnique({
      where: {
        groupId_userId: { groupId: expense.event.groupId, userId: callerId },
      },
    });
    if (!membership) {
      throw new ForbiddenException('Kamu bukan anggota grup event ini.');
    }

    return { expense };
  }

  // Perbarui pengeluaran dan hitung ulang pembagian secara atomik
  async updateExpense(
    expenseId: string,
    callerId: string,
    dto: UpdateExpenseDto,
    receiptFile?: Express.Multer.File,
  ) {
    let newReceiptPath: string | null = null;
    try {
      if (receiptFile) {
        newReceiptPath = validateSavedImageOrDelete(receiptFile, 'receipts');
      }

      const existing = await this.prisma.expense.findUnique({
        where: { id: expenseId },
        include: {
          event: { select: { id: true, groupId: true } },
          items: true,
          shares: true,
        },
      });
      if (!existing) {
        throw new NotFoundException('Pengeluaran tidak ditemukan.');
      }

      const membership = await this.prisma.groupMember.findUnique({
        where: {
          groupId_userId: { groupId: existing.event.groupId, userId: callerId },
        },
      });
      if (!membership) {
        throw new ForbiddenException('Kamu bukan anggota grup event ini.');
      }

      const isAdmin = membership.role === GroupRole.ADMIN;
      if (existing.createdById !== callerId && !isAdmin) {
        throw new ForbiddenException(
          'Hanya pembuat pengeluaran atau admin grup yang bisa mengubah pengeluaran ini.',
        );
      }

      await this.assertEventNotLockedForEdit(existing.eventId);

      const paidById = dto.paidById ?? existing.paidById;
      const splitType = dto.splitType ?? existing.splitType;
      const taxAndServiceAmount =
        dto.taxAndServiceAmount ?? existing.taxAndServiceAmount;
      const discountAmount = dto.discountAmount ?? existing.discountAmount;

      const participantIds =
        dto.participantIds ?? existing.shares.map((s) => s.userId);
      const items: ExpenseItemDto[] =
        dto.items ??
        existing.items.map((item) => ({
          name: item.name,
          quantity: item.quantity,
          price: item.price,
          assignedUserIds: item.assignedUserIds,
        }));

      const memberIds = await this.getGroupMemberIds(existing.event.groupId);
      this.assertAllMembersBelongToGroup(
        memberIds,
        paidById,
        splitType,
        participantIds,
        items,
      );

      const splitResult =
        splitType === SplitType.EQUAL
          ? computeExpenseSplit({
              splitType: SplitType.EQUAL,
              paidById,
              subtotalAmount: dto.subtotalAmount ?? existing.subtotalAmount,
              taxAndServiceAmount,
              discountAmount,
              participantIds,
            })
          : computeExpenseSplit({
              splitType: SplitType.ITEMIZED,
              paidById,
              taxAndServiceAmount,
              discountAmount,
              items,
            });

      const oldReceiptPath = existing.receiptPath;

      const updated = await this.prisma.$transaction(async (tx) => {
        await tx.expenseItem.deleteMany({ where: { expenseId } });
        await tx.expenseShare.deleteMany({ where: { expenseId } });

        const saved = await tx.expense.update({
          where: { id: expenseId },
          data: {
            title: dto.title ?? existing.title,
            category: dto.category ?? existing.category,
            paidById,
            splitType,
            subtotalAmount: splitResult.subtotalAmount,
            taxAndServiceAmount: splitResult.taxAndServiceAmount,
            discountAmount: splitResult.discountAmount,
            totalAmount: splitResult.totalAmount,
            ...(newReceiptPath ? { receiptPath: newReceiptPath } : {}),
            ...(splitType === SplitType.ITEMIZED
              ? {
                  items: {
                    create: items.map((item) => ({
                      name: item.name,
                      quantity: item.quantity,
                      price: item.price,
                      assignedUserIds: Array.from(new Set(item.assignedUserIds)),
                    })),
                  },
                }
              : {}),
            shares: {
              create: splitResult.shares.map((s) => ({
                userId: s.userId,
                amountOwed: s.amountOwed,
              })),
            },
          },
          include: EXPENSE_INCLUDE,
        });

        await this.eventBalanceService.reEvaluateEventStatus(
          tx,
          existing.eventId,
        );

        return saved;
      });

      if (newReceiptPath && oldReceiptPath && oldReceiptPath !== newReceiptPath) {
        safeDeleteRelativeUpload(oldReceiptPath);
      }

      return { expense: updated };
    } catch (err) {
      if (newReceiptPath) {
        safeDeleteRelativeUpload(newReceiptPath);
      } else if (receiptFile?.path) {
        safeDeleteAbsoluteFile(receiptFile.path);
      }
      throw err;
    }
  }

  // Hapus pengeluaran, evaluasi ulang status event, dan bersihkan file struk
  async deleteExpense(expenseId: string, callerId: string) {
    const existing = await this.prisma.expense.findUnique({
      where: { id: expenseId },
      include: { event: { select: { id: true, groupId: true } } },
    });
    if (!existing) {
      throw new NotFoundException('Pengeluaran tidak ditemukan.');
    }

    const membership = await this.prisma.groupMember.findUnique({
      where: {
        groupId_userId: { groupId: existing.event.groupId, userId: callerId },
      },
    });
    if (!membership) {
      throw new ForbiddenException('Kamu bukan anggota grup event ini.');
    }

    const isAdmin = membership.role === GroupRole.ADMIN;
    if (existing.createdById !== callerId && !isAdmin) {
      throw new ForbiddenException(
        'Hanya pembuat pengeluaran atau admin grup yang bisa menghapus pengeluaran ini.',
      );
    }

    await this.assertEventNotLockedForEdit(existing.eventId);

    await this.prisma.$transaction(async (tx) => {
      await tx.expense.delete({ where: { id: expenseId } });
      await this.eventBalanceService.reEvaluateEventStatus(tx, existing.eventId);
    });

    if (existing.receiptPath) {
      safeDeleteRelativeUpload(existing.receiptPath);
    }

    return { message: 'Pengeluaran berhasil dihapus.' };
  }
}
