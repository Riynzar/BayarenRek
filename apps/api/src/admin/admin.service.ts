import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import {
  EventStatus,
  Prisma,
  SettlementStatus,
  SystemRole,
} from '@prisma/client';
import { buildPaginationMeta } from '../common/utils/pagination.util';
import { ReminderCronService } from '../notifications/reminder-cron.service';
import { PrismaService } from '../prisma/prisma.service';
import {
  AdminGroupsQueryDto,
  AdminUsersQueryDto,
  UpdateUserSuspendDto,
  UpdateUserSystemRoleDto,
} from './dto/admin-queries.dto';

// Service logika panel Admin Website (monitoring, moderasi user, cron)
@Injectable()
export class AdminService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly configService: ConfigService,
    private readonly reminderCronService: ReminderCronService,
  ) {}

  // Ping endpoint /health microservice OCR Python buat cek statusnya
  private async checkOcrHealth(): Promise<{
    ok: boolean;
    mock: boolean;
    modelLoaded: boolean;
  }> {
    const mockMode =
      (this.configService.get<string>('OCR_MOCK') || 'true').toLowerCase() ===
      'true';
    if (mockMode) {
      return { ok: true, mock: true, modelLoaded: true };
    }

    const ocrBaseUrl = (
      this.configService.get<string>('OCR_SERVICE_URL') ||
      'http://localhost:8000'
    ).replace(/\/$/, '');

    try {
      const res = await fetch(`${ocrBaseUrl}/health`, {
        signal: AbortSignal.timeout(3000),
      });
      if (!res.ok) {
        return { ok: false, mock: false, modelLoaded: false };
      }
      const data = (await res.json()) as {
        mock?: boolean;
        modelLoaded?: boolean;
      };
      return {
        ok: true,
        mock: Boolean(data.mock),
        modelLoaded: Boolean(data.modelLoaded),
      };
    } catch {
      return { ok: false, mock: false, modelLoaded: false };
    }
  }

  // Hitung agregasi statistik platform, volume transaksi, & health check
  async getOverview() {
    const [
      usersCount,
      adminsCount,
      suspendedUsersCount,
      groupsCount,
      eventsCount,
      openEventsCount,
      settledEventsCount,
      expensesAgg,
      pendingSettlementsCount,
      confirmedSettlementsAgg,
      recentUsers,
      recentGroups,
      ocrHealth,
    ] = await Promise.all([
      this.prisma.user.count(),
      this.prisma.user.count({ where: { systemRole: SystemRole.ADMIN } }),
      this.prisma.user.count({ where: { isSuspended: true } }),
      this.prisma.group.count(),
      this.prisma.event.count(),
      this.prisma.event.count({ where: { status: EventStatus.OPEN } }),
      this.prisma.event.count({ where: { status: EventStatus.SETTLED } }),
      this.prisma.expense.aggregate({
        _count: true,
        _sum: { totalAmount: true },
      }),
      this.prisma.settlement.count({
        where: { status: SettlementStatus.PENDING_CONFIRMATION },
      }),
      this.prisma.settlement.aggregate({
        where: { status: SettlementStatus.CONFIRMED },
        _count: true,
        _sum: { amount: true },
      }),
      this.prisma.user.findMany({
        orderBy: { createdAt: 'desc' },
        take: 5,
        select: {
          id: true,
          name: true,
          username: true,
          email: true,
          systemRole: true,
          isSuspended: true,
          createdAt: true,
        },
      }),
      this.prisma.group.findMany({
        orderBy: { createdAt: 'desc' },
        take: 5,
        select: {
          id: true,
          name: true,
          createdAt: true,
          createdBy: { select: { id: true, name: true, username: true } },
          _count: { select: { members: true, events: true } },
        },
      }),
      this.checkOcrHealth(),
    ]);

    return {
      counts: {
        users: usersCount,
        admins: adminsCount,
        suspendedUsers: suspendedUsersCount,
        groups: groupsCount,
        events: eventsCount,
        openEvents: openEventsCount,
        settledEvents: settledEventsCount,
        expenses: expensesAgg._count,
        totalExpenseVolume: expensesAgg._sum.totalAmount ?? 0,
        pendingSettlements: pendingSettlementsCount,
        confirmedSettlements: confirmedSettlementsAgg._count,
        totalConfirmedVolume: confirmedSettlementsAgg._sum.amount ?? 0,
      },
      health: {
        database: true,
        ocr: ocrHealth,
        smtpConfigured: Boolean(
          (this.configService.get<string>('SMTP_HOST') || '').trim(),
        ),
        webPushConfigured: Boolean(
          (this.configService.get<string>('VAPID_PUBLIC_KEY') || '').trim() &&
            (this.configService.get<string>('VAPID_PRIVATE_KEY') || '').trim(),
        ),
        timestamp: new Date().toISOString(),
      },
      recentUsers,
      recentGroups: recentGroups.map((g) => ({
        id: g.id,
        name: g.name,
        createdAt: g.createdAt,
        createdBy: g.createdBy,
        memberCount: g._count.members,
        eventCount: g._count.events,
      })),
    };
  }

  // Query daftar user dengan filter role, status suspend, & pencarian
  async listUsers(query: AdminUsersQueryDto) {
    const page = query.page ?? 1;
    const limit = query.limit ?? 10;
    const q = (query.q ?? '').trim();

    const where: Prisma.UserWhereInput = {
      ...(query.role && query.role !== 'ALL'
        ? { systemRole: query.role as SystemRole }
        : {}),
      ...(query.status === 'ACTIVE'
        ? { isSuspended: false }
        : query.status === 'SUSPENDED'
          ? { isSuspended: true }
          : {}),
      ...(q
        ? {
            OR: [
              { name: { contains: q, mode: 'insensitive' } },
              { username: { contains: q, mode: 'insensitive' } },
              { email: { contains: q, mode: 'insensitive' } },
            ],
          }
        : {}),
    };

    const [total, users] = await Promise.all([
      this.prisma.user.count({ where }),
      this.prisma.user.findMany({
        where,
        orderBy: [{ systemRole: 'desc' }, { createdAt: 'desc' }],
        skip: (page - 1) * limit,
        take: limit,
        select: {
          id: true,
          name: true,
          username: true,
          email: true,
          systemRole: true,
          isSuspended: true,
          avatarPath: true,
          pushSubscription: true,
          createdAt: true,
          _count: {
            select: {
              groupMemberships: true,
              paidExpenses: true,
              createdGroups: true,
            },
          },
        },
      }),
    ]);

    return {
      data: users.map((u) => ({
        id: u.id,
        name: u.name,
        username: u.username,
        email: u.email,
        systemRole: u.systemRole,
        isSuspended: u.isSuspended,
        avatarPath: u.avatarPath,
        hasPushSubscription: Boolean(u.pushSubscription),
        createdAt: u.createdAt,
        groupCount: u._count.groupMemberships,
        paidExpenseCount: u._count.paidExpenses,
      })),
      meta: buildPaginationMeta(page, limit, total),
    };
  }

  // Promosi/demosi role ADMIN website dengan proteksi minimal 1 admin
  async updateUserSystemRole(
    callerId: string,
    targetUserId: string,
    dto: UpdateUserSystemRoleDto,
  ) {
    if (callerId === targetUserId && dto.systemRole !== SystemRole.ADMIN) {
      throw new BadRequestException(
        'Kamu tidak bisa mencabut hak Admin Website milikmu sendiri.',
      );
    }

    const target = await this.prisma.user.findUnique({
      where: { id: targetUserId },
      select: { id: true, systemRole: true, isSuspended: true },
    });
    if (!target) {
      throw new NotFoundException('Pengguna tidak ditemukan.');
    }

    if (
      target.systemRole === SystemRole.ADMIN &&
      dto.systemRole === SystemRole.USER
    ) {
      const activeAdmins = await this.prisma.user.count({
        where: { systemRole: SystemRole.ADMIN, isSuspended: false },
      });
      if (activeAdmins <= 1) {
        throw new BadRequestException(
          'Minimal harus ada satu Admin Website yang aktif.',
        );
      }
    }

    const updated = await this.prisma.user.update({
      where: { id: targetUserId },
      data: { systemRole: dto.systemRole },
      select: {
        id: true,
        name: true,
        username: true,
        email: true,
        systemRole: true,
        isSuspended: true,
        createdAt: true,
      },
    });

    return { user: updated };
  }

  // Suspend/aktifkan user sekaligus cabut semua sesi aktifnya di DB
  async updateUserSuspend(
    callerId: string,
    targetUserId: string,
    dto: UpdateUserSuspendDto,
  ) {
    if (callerId === targetUserId && dto.isSuspended) {
      throw new BadRequestException(
        'Kamu tidak bisa menonaktifkan akunmu sendiri.',
      );
    }

    const target = await this.prisma.user.findUnique({
      where: { id: targetUserId },
      select: { id: true, systemRole: true, isSuspended: true },
    });
    if (!target) {
      throw new NotFoundException('Pengguna tidak ditemukan.');
    }

    if (dto.isSuspended && target.systemRole === SystemRole.ADMIN) {
      const activeAdmins = await this.prisma.user.count({
        where: { systemRole: SystemRole.ADMIN, isSuspended: false },
      });
      if (activeAdmins <= 1) {
        throw new BadRequestException(
          'Tidak bisa menonaktifkan satu-satunya Admin Website yang aktif.',
        );
      }
    }

    const updated = await this.prisma.$transaction(async (tx) => {
      const user = await tx.user.update({
        where: { id: targetUserId },
        data: { isSuspended: dto.isSuspended },
        select: {
          id: true,
          name: true,
          username: true,
          email: true,
          systemRole: true,
          isSuspended: true,
          createdAt: true,
        },
      });
      if (dto.isSuspended) {
        await tx.refreshToken.updateMany({
          where: { userId: targetUserId, revoked: false },
          data: { revoked: true },
        });
      }
      return user;
    });

    return { user: updated };
  }

  // Cabut paksa seluruh refresh token aktif milik user tertentu
  async revokeUserSessions(targetUserId: string) {
    const target = await this.prisma.user.findUnique({
      where: { id: targetUserId },
      select: { id: true, username: true },
    });
    if (!target) {
      throw new NotFoundException('Pengguna tidak ditemukan.');
    }

    const res = await this.prisma.refreshToken.updateMany({
      where: { userId: targetUserId, revoked: false },
      data: { revoked: true },
    });

    return {
      revokedCount: res.count,
      message: `Semua sesi aktif @${target.username} telah dicabut.`,
    };
  }

  // Ambil daftar semua grup di website + total pengeluaran tiap grup
  async listAllGroups(query: AdminGroupsQueryDto) {
    const page = query.page ?? 1;
    const limit = query.limit ?? 10;
    const q = (query.q ?? '').trim();

    const where: Prisma.GroupWhereInput = q
      ? {
          OR: [
            { name: { contains: q, mode: 'insensitive' } },
            { description: { contains: q, mode: 'insensitive' } },
          ],
        }
      : {};

    const [total, groups] = await Promise.all([
      this.prisma.group.count({ where }),
      this.prisma.group.findMany({
        where,
        orderBy: { createdAt: 'desc' },
        skip: (page - 1) * limit,
        take: limit,
        include: {
          createdBy: { select: { id: true, name: true, username: true } },
          events: {
            select: {
              status: true,
              expenses: { select: { totalAmount: true } },
            },
          },
          _count: { select: { members: true, events: true } },
        },
      }),
    ]);

    return {
      data: groups.map((g) => {
        const totalExpenseAmount = g.events.reduce(
          (sum, ev) =>
            sum + ev.expenses.reduce((es, exp) => es + exp.totalAmount, 0),
          0,
        );
        const openEventCount = g.events.filter(
          (ev) => ev.status === EventStatus.OPEN,
        ).length;
        return {
          id: g.id,
          name: g.name,
          description: g.description,
          createdAt: g.createdAt,
          createdBy: g.createdBy,
          memberCount: g._count.members,
          eventCount: g._count.events,
          openEventCount,
          totalExpenseAmount,
        };
      }),
      meta: buildPaginationMeta(page, limit, total),
    };
  }

  // Jalankan pemindaian pengingat utang secara manual dan laporkan jumlahnya
  async triggerDebtReminders() {
    const sentCount = await this.reminderCronService.runDebtReminders(
      new Date(),
    );
    return {
      sentCount,
      message:
        sentCount > 0
          ? `Berhasil mengirim ${sentCount} pengingat utang!`
          : 'Tidak ada utang jatuh tempo kelipatan 3 hari untuk diingatkan saat ini.',
    };
  }
}
