import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import {
  FriendshipStatus,
  GroupInvitationStatus,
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

  // Ambil daftar grup pengguna dengan pencarian dan paginasi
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

  // Buat grup baru dan daftarkan pembuat sebagai admin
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

  // Ambil detail grup, anggota, dan undangan tertunda (admin)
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
        invitations: {
          where: { status: GroupInvitationStatus.PENDING },
          orderBy: { createdAt: 'desc' },
          include: {
            invitee: {
              select: {
                id: true,
                name: true,
                username: true,
                avatarPath: true,
              },
            },
            inviter: {
              select: {
                id: true,
                name: true,
                username: true,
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
    const myRole = myMembership?.role ?? GroupRole.MEMBER;
    const { invitations, ...groupRest } = group;
    return {
      group: {
        ...groupRest,
        myRole,
        pendingInvitations:
          myRole === GroupRole.ADMIN
            ? invitations.map((inv) => ({
                id: inv.id,
                groupId: inv.groupId,
                status: inv.status,
                createdAt: inv.createdAt,
                invitee: inv.invitee,
                inviter: inv.inviter,
              }))
            : [],
      },
    };
  }

  // Perbarui informasi nama dan deskripsi grup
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

  // Pastikan anggota tidak punya utang atau pelunasan tertunda di grup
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

  // Pastikan seluruh event dalam grup sudah lunas sepenuhnya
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
      // Helper akumulasi saldo bersih per pengguna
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

  // Hapus grup jika tinggal admin sendiri dan saldo lunas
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

  // Naikkan peran anggota grup menjadi admin lalu kirim notifikasi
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

  // Masukkan teman langsung atau kirim undangan verifikasi ke non-teman
  async addMember(groupId: string, callerId: string, dto: AddGroupMemberDto) {
    let targetUser: {
      id: string;
      name: string;
      username: string;
      avatarPath: string | null;
    } | null = null;
    let isAcceptedFriend = false;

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
          'Pengguna belum ada di daftar teman. Undang lewat username/email persis untuk mengirim verifikasi masuk grup, atau berteman dulu.',
        );
      }

      isAcceptedFriend = true;
      targetUser = await this.prisma.user.findUnique({
        where: { id: dto.userId },
        select: { id: true, name: true, username: true, avatarPath: true },
      });
    } else if (dto.identifier?.trim()) {
      const raw = dto.identifier.trim();
      const ident = (raw.startsWith('@') ? raw.slice(1) : raw).toLowerCase();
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

    // Check friendship when added by username/email so friends bypass invite verification.
    if (!isAcceptedFriend) {
      const friendship = await this.prisma.friendship.findFirst({
        where: {
          status: FriendshipStatus.ACCEPTED,
          OR: [
            { requesterId: callerId, addresseeId: targetUser.id },
            { requesterId: targetUser.id, addresseeId: callerId },
          ],
        },
      });
      isAcceptedFriend = Boolean(friendship);
    }

    // Case 1: Already ACCEPTED friends -> join group directly without verification.
    if (isAcceptedFriend) {
      const member = await this.prisma.$transaction(async (tx) => {
        const created = await tx.groupMember.create({
          data: {
            groupId,
            userId: targetUser!.id,
            role: GroupRole.MEMBER,
          },
          include: {
            group: { select: { name: true } },
            user: {
              select: { id: true, name: true, username: true, avatarPath: true },
            },
          },
        });

        await tx.groupInvitation.updateMany({
          where: {
            groupId,
            inviteeId: targetUser!.id,
            status: GroupInvitationStatus.PENDING,
          },
          data: {
            status: GroupInvitationStatus.ACCEPTED,
            respondedAt: new Date(),
          },
        });

        return created;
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

      return {
        addedDirectly: true,
        invitationPending: false,
        member,
        message: `${targetUser.name} langsung masuk grup karena sudah berteman!`,
      };
    }

    // Case 2: Not yet friends -> send verification invitation requiring invitee approval.
    const existingInvite = await this.prisma.groupInvitation.findUnique({
      where: {
        groupId_inviteeId: { groupId, inviteeId: targetUser.id },
      },
    });
    if (existingInvite?.status === GroupInvitationStatus.PENDING) {
      throw new ConflictException(
        'Undangan masuk grup untuk pengguna ini sudah dikirim dan sedang menunggu persetujuan.',
      );
    }

    const [group, caller] = await Promise.all([
      this.prisma.group.findUniqueOrThrow({
        where: { id: groupId },
        select: { id: true, name: true },
      }),
      this.prisma.user.findUnique({
        where: { id: callerId },
        select: { name: true },
      }),
    ]);

    const invitation = await this.prisma.groupInvitation.upsert({
      where: {
        groupId_inviteeId: { groupId, inviteeId: targetUser.id },
      },
      create: {
        groupId,
        inviterId: callerId,
        inviteeId: targetUser.id,
        status: GroupInvitationStatus.PENDING,
      },
      update: {
        inviterId: callerId,
        status: GroupInvitationStatus.PENDING,
        createdAt: new Date(),
        respondedAt: null,
      },
      include: {
        group: { select: { id: true, name: true } },
        invitee: {
          select: { id: true, name: true, username: true, avatarPath: true },
        },
        inviter: {
          select: { id: true, name: true, username: true },
        },
      },
    });

    await this.notificationsService.notifyUser({
      userId: targetUser.id,
      type: NotificationType.GROUP,
      title: 'Undangan Masuk Grup',
      message: `${caller?.name ?? 'Seseorang'} mengundangmu masuk ke grup "${group.name}". Konfirmasi apakah kamu mau bergabung, rek!`,
      linkUrl: '/groups?tab=invitations',
      ctaLabel: 'Lihat Undangan Grup',
      sendEmail: true,
    });

    return {
      addedDirectly: false,
      invitationPending: true,
      invitation,
      message: `Undangan terkirim ke ${targetUser.name}! Karena belum berteman, dia perlu menyetujui dulu sebelum masuk grup.`,
    };
  }

  // Ambil semua undangan grup masuk yang belum ditanggapi
  async listIncomingInvitations(callerId: string) {
    const invitations = await this.prisma.groupInvitation.findMany({
      where: {
        inviteeId: callerId,
        status: GroupInvitationStatus.PENDING,
      },
      orderBy: { createdAt: 'desc' },
      include: {
        group: {
          select: {
            id: true,
            name: true,
            description: true,
            _count: { select: { members: true, events: true } },
          },
        },
        inviter: {
          select: { id: true, name: true, username: true, avatarPath: true },
        },
      },
    });

    return {
      data: invitations.map((inv) => ({
        id: inv.id,
        groupId: inv.groupId,
        status: inv.status,
        createdAt: inv.createdAt,
        inviter: inv.inviter,
        group: {
          id: inv.group.id,
          name: inv.group.name,
          description: inv.group.description,
          memberCount: inv.group._count.members,
          eventCount: inv.group._count.events,
        },
      })),
    };
  }

  // Setujui undangan grup dan tambahkan user sebagai anggota atomik
  async acceptInvitation(invitationId: string, callerId: string) {
    const invitation = await this.prisma.groupInvitation.findUnique({
      where: { id: invitationId },
      include: {
        group: { select: { id: true, name: true } },
        invitee: { select: { id: true, name: true, username: true } },
      },
    });
    if (!invitation) {
      throw new NotFoundException('Undangan grup tidak ditemukan.');
    }
    if (invitation.inviteeId !== callerId) {
      throw new ForbiddenException(
        'Kamu tidak berhak menanggapi undangan grup ini.',
      );
    }
    if (invitation.status !== GroupInvitationStatus.PENDING) {
      throw new BadRequestException(
        'Undangan grup ini sudah ditanggapi sebelumnya.',
      );
    }

    const { updatedInvitation, member } = await this.prisma.$transaction(
      async (tx) => {
        const inv = await tx.groupInvitation.update({
          where: { id: invitationId },
          data: {
            status: GroupInvitationStatus.ACCEPTED,
            respondedAt: new Date(),
          },
        });
        const mem = await tx.groupMember.upsert({
          where: {
            groupId_userId: { groupId: invitation.groupId, userId: callerId },
          },
          create: {
            groupId: invitation.groupId,
            userId: callerId,
            role: GroupRole.MEMBER,
          },
          update: {},
          include: {
            user: {
              select: { id: true, name: true, username: true, avatarPath: true },
            },
          },
        });
        return { updatedInvitation: inv, member: mem };
      },
    );

    await this.notificationsService.notifyUser({
      userId: invitation.inviterId,
      type: NotificationType.GROUP,
      title: 'Undangan Grup Diterima',
      message: `${invitation.invitee.name} (@${invitation.invitee.username}) menerima undangan dan bergabung ke grup "${invitation.group.name}".`,
      linkUrl: `/groups/${invitation.groupId}`,
      ctaLabel: 'Buka Grup',
      sendEmail: true,
    });

    return {
      invitation: updatedInvitation,
      member,
      group: invitation.group,
      message: `Sip! Kamu resmi bergabung ke grup "${invitation.group.name}".`,
    };
  }

  // Tolak undangan grup lalu beri notifikasi ke pengundang
  async rejectInvitation(invitationId: string, callerId: string) {
    const invitation = await this.prisma.groupInvitation.findUnique({
      where: { id: invitationId },
      include: {
        group: { select: { id: true, name: true } },
        invitee: { select: { id: true, name: true, username: true } },
      },
    });
    if (!invitation) {
      throw new NotFoundException('Undangan grup tidak ditemukan.');
    }
    if (invitation.inviteeId !== callerId) {
      throw new ForbiddenException(
        'Kamu tidak berhak menanggapi undangan grup ini.',
      );
    }
    if (invitation.status !== GroupInvitationStatus.PENDING) {
      throw new BadRequestException(
        'Undangan grup ini sudah ditanggapi sebelumnya.',
      );
    }

    const updated = await this.prisma.groupInvitation.update({
      where: { id: invitationId },
      data: {
        status: GroupInvitationStatus.REJECTED,
        respondedAt: new Date(),
      },
    });

    await this.notificationsService.notifyUser({
      userId: invitation.inviterId,
      type: NotificationType.GROUP,
      title: 'Undangan Grup Ditolak',
      message: `${invitation.invitee.name} (@${invitation.invitee.username}) menolak undangan masuk ke grup "${invitation.group.name}".`,
      linkUrl: `/groups/${invitation.groupId}`,
      ctaLabel: 'Buka Grup',
      sendEmail: true,
    });

    return {
      invitation: updated,
      message: `Undangan masuk grup "${invitation.group.name}" ditolak.`,
    };
  }

  // Batalkan undangan grup tertunda oleh admin grup
  async cancelInvitation(groupId: string, invitationId: string) {
    const invitation = await this.prisma.groupInvitation.findUnique({
      where: { id: invitationId },
    });
    if (!invitation || invitation.groupId !== groupId) {
      throw new NotFoundException('Undangan grup tidak ditemukan.');
    }
    if (invitation.status !== GroupInvitationStatus.PENDING) {
      throw new BadRequestException(
        'Hanya undangan yang sedang menunggu persetujuan yang dapat dibatalkan.',
      );
    }

    await this.prisma.groupInvitation.delete({ where: { id: invitationId } });
    return { message: 'Undangan masuk grup berhasil dibatalkan.' };
  }

  // Keluarkan anggota atau keluar grup setelah validasi saldo dan admin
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
