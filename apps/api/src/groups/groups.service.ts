import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import {
  FriendshipStatus,
  GroupRole,
  NotificationType,
  Prisma,
  SettlementStatus,
} from '@prisma/client';
import { buildPaginationMeta } from '../common/utils/pagination.util';
import { NotificationsService } from '../notifications/notifications.service';
import { PrismaService } from '../prisma/prisma.service';
import { AddGroupMemberDto } from './dto/add-group-member.dto';
import { CreateGroupDto } from './dto/create-group.dto';
import { ListGroupsQueryDto } from './dto/list-groups-query.dto';
import { UpdateGroupDto } from './dto/update-group.dto';

@Injectable()
export class GroupsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly notificationsService: NotificationsService,
  ) {}

  async listGroups(callerId: string, query: ListGroupsQueryDto) {
    const page = query.page ?? 1;
    const limit = query.limit ?? 10;
    const q = (query.q ?? '').trim();

    const where: Prisma.GroupWhereInput = {
      members: { some: { userId: callerId } },
      ...(q
        ? {
            OR: [
              { name: { contains: q, mode: 'insensitive' } },
              { description: { contains: q, mode: 'insensitive' } },
            ],
          }
        : {}),
    };

    const [total, groups] = await Promise.all([
      this.prisma.group.count({ where }),
      this.prisma.group.findMany({
        where,
        orderBy: { createdAt: 'desc' },
        skip: (page - 1) * limit,
        take: limit,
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
          _count: {
            select: { events: true, members: true },
          },
        },
      }),
    ]);

    const data = groups.map((g) => {
      const myMembership = g.members.find((m) => m.userId === callerId);
      return {
        id: g.id,
        name: g.name,
        description: g.description,
        createdById: g.createdById,
        createdAt: g.createdAt,
        myRole: myMembership?.role ?? GroupRole.MEMBER,
        memberCount: g._count.members,
        eventCount: g._count.events,
        members: g.members.map((m) => ({
          id: m.id,
          userId: m.userId,
          role: m.role,
          joinedAt: m.joinedAt,
          user: m.user,
        })),
      };
    });

    return {
      data,
      meta: buildPaginationMeta(page, limit, total),
    };
  }

  async createGroup(callerId: string, dto: CreateGroupDto) {
    const group = await this.prisma.$transaction(async (tx) => {
      const created = await tx.group.create({
        data: {
          name: dto.name,
          description: dto.description ?? null,
          createdById: callerId,
        },
      });

      await tx.groupMember.create({
        data: {
          groupId: created.id,
          userId: callerId,
          role: GroupRole.ADMIN,
        },
      });

      return tx.group.findUniqueOrThrow({
        where: { id: created.id },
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
          _count: { select: { events: true, members: true } },
        },
      });
    });

    return { group };
  }

  async getGroup(groupId: string, callerId: string) {
    const group = await this.prisma.group.findUnique({
      where: { id: groupId },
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
        _count: { select: { events: true, members: true } },
      },
    });

    if (!group) {
      throw new NotFoundException('Grup tidak ditemukan.');
    }

    const myMembership = group.members.find((m) => m.userId === callerId);
    return {
      group: {
        ...group,
        myRole: myMembership?.role ?? GroupRole.MEMBER,
      },
    };
  }

  async updateGroup(groupId: string, dto: UpdateGroupDto) {
    const updated = await this.prisma.group.update({
      where: { id: groupId },
      data: {
        ...(dto.name !== undefined ? { name: dto.name } : {}),
        ...(dto.description !== undefined
          ? { description: dto.description || null }
          : {}),
      },
    });
    return { group: updated };
  }

  private async assertUserSettledInGroup(
    groupId: string,
    targetUserId: string,
  ): Promise<void> {
    const events = await this.prisma.event.findMany({
      where: { groupId },
      select: {
        id: true,
        title: true,
        expenses: {
          select: {
            paidById: true,
            totalAmount: true,
            shares: {
              where: { userId: targetUserId },
              select: { amountOwed: true },
            },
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
            OR: [{ fromUserId: targetUserId }, { toUserId: targetUserId }],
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

    for (const ev of events) {
      if (
        ev.settlements.some(
          (s) => s.status === SettlementStatus.PENDING_CONFIRMATION,
        )
      ) {
        throw new ConflictException(
          `Belum bisa keluar atau dihapus karena masih ada pelunasan menunggu konfirmasi di event "${ev.title}".`,
        );
      }

      let totalPaid = 0;
      let totalOwed = 0;
      for (const exp of ev.expenses) {
        if (exp.paidById === targetUserId) {
          totalPaid += exp.totalAmount;
        }
        for (const share of exp.shares) {
          totalOwed += share.amountOwed;
        }
      }

      let settledOut = 0;
      let settledIn = 0;
      for (const s of ev.settlements) {
        if (s.status !== SettlementStatus.CONFIRMED) continue;
        if (s.fromUserId === targetUserId) {
          settledOut += s.amount;
        }
        if (s.toUserId === targetUserId) {
          settledIn += s.amount;
        }
      }

      const net = totalPaid - totalOwed + settledOut - settledIn;
      if (net !== 0) {
        throw new ConflictException(
          `Anggota belum bisa keluar atau dihapus karena masih ada saldo belum lunas di event "${ev.title}".`,
        );
      }
    }
  }

  private async assertGroupFullySettled(groupId: string): Promise<void> {
    const events = await this.prisma.event.findMany({
      where: { groupId },
      select: {
        id: true,
        title: true,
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

    for (const ev of events) {
      if (
        ev.settlements.some(
          (s) => s.status === SettlementStatus.PENDING_CONFIRMATION,
        )
      ) {
        throw new ConflictException(
          `Grup belum bisa dihapus karena masih ada pelunasan menunggu konfirmasi di event "${ev.title}".`,
        );
      }

      const netByUser = new Map<string, number>();
      const addNet = (uid: string, delta: number) => {
        netByUser.set(uid, (netByUser.get(uid) ?? 0) + delta);
      };

      for (const exp of ev.expenses) {
        addNet(exp.paidById, exp.totalAmount);
        for (const share of exp.shares) {
          addNet(share.userId, -share.amountOwed);
        }
      }
      for (const s of ev.settlements) {
        if (s.status === SettlementStatus.CONFIRMED) {
          addNet(s.fromUserId, s.amount);
          addNet(s.toUserId, -s.amount);
        }
      }

      for (const net of netByUser.values()) {
        if (net !== 0) {
          throw new ConflictException(
            `Grup belum bisa dihapus karena masih ada saldo belum lunas di event "${ev.title}". Lunasi dulu semua utang agar adil bagi semua peserta!`,
          );
        }
      }
    }
  }

  async deleteGroup(groupId: string) {
    const group = await this.prisma.group.findUnique({
      where: { id: groupId },
      select: { id: true, _count: { select: { members: true } } },
    });
    if (!group) {
      throw new NotFoundException('Grup tidak ditemukan.');
    }

    if (group._count.members > 1) {
      throw new ConflictException(
        'Grup hanya bisa dihapus jika tinggal admin sendiri (semua peserta lain sudah melunasi saldo dan keluar secara sukarela) agar catatan transaksi tidak hilang.',
      );
    }

    await this.assertGroupFullySettled(groupId);
    await this.prisma.group.delete({ where: { id: groupId } });
    return { message: 'Grup berhasil dihapus.' };
  }

  async promoteMemberToAdmin(
    groupId: string,
    callerId: string,
    targetUserId: string,
  ) {
    const targetMembership = await this.prisma.groupMember.findUnique({
      where: { groupId_userId: { groupId, userId: targetUserId } },
      include: {
        group: { select: { name: true } },
        user: {
          select: { id: true, name: true, username: true, avatarPath: true },
        },
      },
    });
    if (!targetMembership) {
      throw new NotFoundException('Anggota tidak ditemukan di grup ini.');
    }
    if (targetMembership.role === GroupRole.ADMIN) {
      throw new ConflictException('Anggota ini sudah menjadi admin grup.');
    }

    const caller = await this.prisma.user.findUnique({
      where: { id: callerId },
      select: { name: true },
    });

    const updated = await this.prisma.groupMember.update({
      where: { groupId_userId: { groupId, userId: targetUserId } },
      data: { role: GroupRole.ADMIN },
      include: {
        user: {
          select: { id: true, name: true, username: true, avatarPath: true },
        },
      },
    });

    await this.notificationsService.notifyUser({
      userId: targetUserId,
      type: NotificationType.GROUP,
      title: 'Kamu Jadi Admin Grup!',
      message: `${caller?.name ?? 'Admin'} menjadikanmu Admin di grup "${targetMembership.group.name}".`,
      linkUrl: `/groups/${groupId}`,
      ctaLabel: 'Buka Grup',
      sendEmail: true,
    });

    return { member: updated };
  }

  async addMember(groupId: string, callerId: string, dto: AddGroupMemberDto) {
    let targetUser: { id: string; name: string; username: string; avatarPath: string | null } | null =
      null;

    if (dto.userId) {
      // Adding by userId requires an accepted friendship with the caller.
      const friendship = await this.prisma.friendship.findFirst({
        where: {
          status: FriendshipStatus.ACCEPTED,
          OR: [
            { requesterId: callerId, addresseeId: dto.userId },
            { requesterId: dto.userId, addresseeId: callerId },
          ],
        },
      });
      if (!friendship) {
        throw new BadRequestException(
          'Pengguna belum ada di daftar teman. Tambahkan lewat username/email persis atau kirim permintaan pertemanan dulu.',
        );
      }

      targetUser = await this.prisma.user.findUnique({
        where: { id: dto.userId },
        select: { id: true, name: true, username: true, avatarPath: true },
      });
    } else if (dto.identifier?.trim()) {
      const ident = dto.identifier.trim().toLowerCase();
      targetUser = await this.prisma.user.findFirst({
        where: {
          OR: [{ username: ident }, { email: ident }],
        },
        select: { id: true, name: true, username: true, avatarPath: true },
      });
    } else {
      throw new BadRequestException(
        'Pilih teman (userId) atau masukkan username/email yang tepat.',
      );
    }

    if (!targetUser) {
      throw new NotFoundException('Pengguna tidak ditemukan.');
    }

    const existing = await this.prisma.groupMember.findUnique({
      where: { groupId_userId: { groupId, userId: targetUser.id } },
    });
    if (existing) {
      throw new ConflictException('Pengguna sudah menjadi anggota grup ini.');
    }

    const member = await this.prisma.groupMember.create({
      data: {
        groupId,
        userId: targetUser.id,
        role: GroupRole.MEMBER,
      },
      include: {
        group: { select: { name: true } },
        user: {
          select: { id: true, name: true, username: true, avatarPath: true },
        },
      },
    });

    await this.notificationsService.notifyUser({
      userId: targetUser.id,
      type: NotificationType.GROUP,
      title: 'Masuk Grup Baru',
      message: `Kamu baru ditambahkan ke grup "${member.group.name}". Yuk cek event-nya, rek!`,
      linkUrl: `/groups/${groupId}`,
      ctaLabel: 'Buka Grup',
      sendEmail: true,
    });

    return { member };
  }

  async removeMember(
    groupId: string,
    callerId: string,
    targetUserId: string,
  ) {
    const group = await this.prisma.group.findUnique({
      where: { id: groupId },
      select: { id: true },
    });
    if (!group) {
      throw new NotFoundException('Grup tidak ditemukan.');
    }

    const callerMembership = await this.prisma.groupMember.findUnique({
      where: { groupId_userId: { groupId, userId: callerId } },
    });
    if (!callerMembership) {
      throw new ForbiddenException('Kamu bukan anggota grup ini.');
    }

    const isSelfLeave = callerId === targetUserId;
    if (!isSelfLeave && callerMembership.role !== GroupRole.ADMIN) {
      throw new ForbiddenException(
        'Hanya admin grup yang bisa mengeluarkan anggota lain.',
      );
    }

    const targetMembership = await this.prisma.groupMember.findUnique({
      where: { groupId_userId: { groupId, userId: targetUserId } },
    });
    if (!targetMembership) {
      throw new NotFoundException('Anggota tidak ditemukan di grup ini.');
    }

    // Check unsettled balances & pending settlements first for ALL roles (including ADMIN).
    await this.assertUserSettledInGroup(groupId, targetUserId);

    const totalMembers = await this.prisma.groupMember.count({
      where: { groupId },
    });

    // Prevent leaving/removing the sole admin while other members still exist.
    if (targetMembership.role === GroupRole.ADMIN) {
      const adminCount = await this.prisma.groupMember.count({
        where: { groupId, role: GroupRole.ADMIN },
      });
      if (adminCount <= 1 && totalMembers > 1) {
        throw new BadRequestException(
          'Tidak bisa keluar karena kamu satu-satunya admin. Jadikan anggota lain sebagai Admin terlebih dahulu.',
        );
      }
    }

    // If the last member leaves after everything is settled, clean up the empty group.
    if (totalMembers <= 1) {
      await this.assertGroupFullySettled(groupId);
      await this.prisma.group.delete({ where: { id: groupId } });
      return {
        message:
          'Kamu keluar sebagai anggota terakhir dan grup kosong telah dihapus.',
      };
    }

    await this.prisma.groupMember.delete({
      where: { groupId_userId: { groupId, userId: targetUserId } },
    });

    return { message: 'Anggota berhasil dihapus dari grup.' };
  }
}
