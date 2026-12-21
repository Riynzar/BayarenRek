import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { FriendshipStatus, NotificationType, Prisma } from '@prisma/client';
import { buildPaginationMeta } from '../common/utils/pagination.util';
import { NotificationsService } from '../notifications/notifications.service';
import { PrismaService } from '../prisma/prisma.service';
import { CreateFriendRequestDto } from './dto/create-friend-request.dto';
import { ListFriendsQueryDto } from './dto/list-friends-query.dto';

@Injectable()
export class FriendsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly notificationsService: NotificationsService,
  ) {}

  // Ambil daftar teman atau undangan pertemanan dengan paginasi
  async listFriends(callerId: string, query: ListFriendsQueryDto) {
    const page = query.page ?? 1;
    const limit = query.limit ?? 10;
    const statusMode = query.status ?? 'ACCEPTED';
    const q = (query.q ?? '').trim();

    const userFilter: Prisma.UserWhereInput | undefined = q
      ? {
          OR: [
            { name: { contains: q, mode: 'insensitive' } },
            { username: { contains: q, mode: 'insensitive' } },
            ...(statusMode === 'ACCEPTED'
              ? [{ email: { contains: q, mode: 'insensitive' as const } }]
              : []),
          ],
        }
      : undefined;

    let where: Prisma.FriendshipWhereInput;
    if (statusMode === 'PENDING_INCOMING') {
      where = {
        addresseeId: callerId,
        status: FriendshipStatus.PENDING,
        ...(userFilter ? { requester: userFilter } : {}),
      };
    } else if (statusMode === 'PENDING_OUTGOING') {
      where = {
        requesterId: callerId,
        status: FriendshipStatus.PENDING,
        ...(userFilter ? { addressee: userFilter } : {}),
      };
    } else {
      where = {
        status: FriendshipStatus.ACCEPTED,
        OR: [
          {
            requesterId: callerId,
            ...(userFilter ? { addressee: userFilter } : {}),
          },
          {
            addresseeId: callerId,
            ...(userFilter ? { requester: userFilter } : {}),
          },
        ],
      };
    }

    const [total, rows] = await Promise.all([
      this.prisma.friendship.count({ where }),
      this.prisma.friendship.findMany({
        where,
        orderBy: { createdAt: 'desc' },
        skip: (page - 1) * limit,
        take: limit,
        include: {
          requester: {
            select: {
              id: true,
              name: true,
              username: true,
              email: true,
              avatarPath: true,
            },
          },
          addressee: {
            select: {
              id: true,
              name: true,
              username: true,
              email: true,
              avatarPath: true,
            },
          },
        },
      }),
    ]);

    const data = rows.map((row) => {
      const isRequester = row.requesterId === callerId;
      const other = isRequester ? row.addressee : row.requester;
      return {
        id: row.id,
        status: row.status,
        direction: isRequester ? 'OUTGOING' : 'INCOMING',
        createdAt: row.createdAt,
        user:
          row.status === FriendshipStatus.ACCEPTED
            ? {
                id: other.id,
                name: other.name,
                username: other.username,
                email: other.email,
                avatarPath: other.avatarPath,
              }
            : {
                id: other.id,
                name: other.name,
                username: other.username,
                avatarPath: other.avatarPath,
              },
      };
    });

    return {
      data,
      meta: buildPaginationMeta(page, limit, total),
    };
  }

  // Kirim ajakan berteman (auto-accept jika ada undangan balik)
  async sendRequest(callerId: string, dto: CreateFriendRequestDto) {
    let targetUser: { id: string; name: string; username: string } | null = null;

    if (dto.addresseeId) {
      targetUser = await this.prisma.user.findUnique({
        where: { id: dto.addresseeId },
        select: { id: true, name: true, username: true },
      });
    } else if (dto.identifier?.trim()) {
      const ident = dto.identifier.trim().toLowerCase();
      targetUser = await this.prisma.user.findFirst({
        where: {
          OR: [{ username: ident }, { email: ident }],
        },
        select: { id: true, name: true, username: true },
      });
    } else {
      throw new BadRequestException(
        'Isi addresseeId atau username/email tujuan.',
      );
    }

    if (!targetUser) {
      throw new NotFoundException('Pengguna tidak ditemukan.');
    }

    if (targetUser.id === callerId) {
      throw new BadRequestException(
        'Tidak bisa mengirim permintaan pertemanan ke diri sendiri.',
      );
    }

    const caller = await this.prisma.user.findUnique({
      where: { id: callerId },
      select: { name: true },
    });
    const callerName = caller?.name ?? 'Seseorang';

    // Enforce single-row invariant per unordered user pair by checking both directions.
    const existing = await this.prisma.friendship.findFirst({
      where: {
        OR: [
          { requesterId: callerId, addresseeId: targetUser.id },
          { requesterId: targetUser.id, addresseeId: callerId },
        ],
      },
    });

    if (existing) {
      if (existing.status === FriendshipStatus.ACCEPTED) {
        throw new ConflictException('Kamu sudah berteman dengan pengguna ini.');
      }

      if (existing.status === FriendshipStatus.PENDING) {
        if (existing.requesterId === callerId) {
          throw new ConflictException(
            'Permintaan pertemanan sudah pernah dikirim.',
          );
        }
        // Mutual pending request: auto-accept immediately!
        const accepted = await this.prisma.friendship.update({
          where: { id: existing.id },
          data: { status: FriendshipStatus.ACCEPTED },
        });
        await this.notificationsService.notifyUser({
          userId: targetUser.id,
          type: NotificationType.FRIEND,
          title: 'Pertemanan Diterima',
          message: `${callerName} menerima permintaan pertemananmu. Yuk patungan bareng, rek!`,
          linkUrl: '/friends?tab=ACCEPTED',
          ctaLabel: 'Lihat Daftar Teman',
          sendEmail: true,
        });
        return { friendship: accepted, autoAccepted: true };
      }

      // Previously REJECTED: reuse the same row so unordered pair uniqueness stays intact.
      const resent = await this.prisma.friendship.update({
        where: { id: existing.id },
        data: {
          requesterId: callerId,
          addresseeId: targetUser.id,
          status: FriendshipStatus.PENDING,
          createdAt: new Date(),
        },
      });
      await this.notificationsService.notifyUser({
        userId: targetUser.id,
        type: NotificationType.FRIEND,
        title: 'Permintaan Pertemanan',
        message: `${callerName} mengajak kamu berteman di BayarenRek!`,
        linkUrl: '/friends?tab=PENDING_INCOMING',
        ctaLabel: 'Lihat Permintaan Teman',
        sendEmail: true,
      });
      return { friendship: resent, autoAccepted: false };
    }

    const friendship = await this.prisma.friendship.create({
      data: {
        requesterId: callerId,
        addresseeId: targetUser.id,
        status: FriendshipStatus.PENDING,
      },
    });

    await this.notificationsService.notifyUser({
      userId: targetUser.id,
      type: NotificationType.FRIEND,
      title: 'Permintaan Pertemanan',
      message: `${callerName} mengajak kamu berteman di BayarenRek!`,
      linkUrl: '/friends?tab=PENDING_INCOMING',
      ctaLabel: 'Lihat Permintaan Teman',
      sendEmail: true,
    });

    return { friendship, autoAccepted: false };
  }

  // Setujui permintaan pertemanan masuk lalu kirim notifikasi
  async acceptRequest(callerId: string, friendshipId: string) {
    const friendship = await this.prisma.friendship.findUnique({
      where: { id: friendshipId },
    });
    if (!friendship) {
      throw new NotFoundException('Permintaan pertemanan tidak ditemukan.');
    }
    if (friendship.addresseeId !== callerId) {
      throw new ForbiddenException(
        'Hanya penerima permintaan yang bisa menyetujui pertemanan.',
      );
    }
    if (friendship.status !== FriendshipStatus.PENDING) {
      throw new BadRequestException('Permintaan pertemanan sudah diproses.');
    }

    const updated = await this.prisma.friendship.update({
      where: { id: friendshipId },
      data: { status: FriendshipStatus.ACCEPTED },
      include: { addressee: { select: { name: true } } },
    });

    await this.notificationsService.notifyUser({
      userId: updated.requesterId,
      type: NotificationType.FRIEND,
      title: 'Pertemanan Diterima',
      message: `${updated.addressee.name} menerima permintaan pertemananmu, rek!`,
      linkUrl: '/friends?tab=ACCEPTED',
      ctaLabel: 'Lihat Daftar Teman',
      sendEmail: true,
    });

    return { friendship: updated };
  }

  // Tolak permintaan pertemanan masuk milik pengguna
  async rejectRequest(callerId: string, friendshipId: string) {
    const friendship = await this.prisma.friendship.findUnique({
      where: { id: friendshipId },
    });
    if (!friendship) {
      throw new NotFoundException('Permintaan pertemanan tidak ditemukan.');
    }
    if (friendship.addresseeId !== callerId) {
      throw new ForbiddenException(
        'Hanya penerima permintaan yang bisa menolak pertemanan.',
      );
    }
    if (friendship.status !== FriendshipStatus.PENDING) {
      throw new BadRequestException('Permintaan pertemanan sudah diproses.');
    }

    const updated = await this.prisma.friendship.update({
      where: { id: friendshipId },
      data: { status: FriendshipStatus.REJECTED },
    });
    return { friendship: updated };
  }

  // Hapus relasi pertemanan atau batalkan permintaan tertunda
  async removeFriend(callerId: string, friendshipId: string) {
    const friendship = await this.prisma.friendship.findUnique({
      where: { id: friendshipId },
    });
    if (!friendship) {
      throw new NotFoundException('Data pertemanan tidak ditemukan.');
    }
    if (
      friendship.requesterId !== callerId &&
      friendship.addresseeId !== callerId
    ) {
      throw new ForbiddenException(
        'Kamu tidak berhak menghapus pertemanan ini.',
      );
    }

    await this.prisma.friendship.delete({ where: { id: friendshipId } });
    return { message: 'Pertemanan berhasil dihapus.' };
  }
}
