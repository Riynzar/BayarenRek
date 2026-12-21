import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { FriendshipStatus, Prisma } from '@prisma/client';
import { AuthService } from '../auth/auth.service';
import {
  safeDeleteRelativeUpload,
  validateSavedImageOrDelete,
} from '../common/uploads/file-validation.util';
import { buildPaginationMeta } from '../common/utils/pagination.util';
import { PrismaService } from '../prisma/prisma.service';
import { SearchUsersQueryDto } from './dto/search-users-query.dto';
import { UpdateProfileDto } from './dto/update-profile.dto';

@Injectable()
export class UsersService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly authService: AuthService,
  ) {}

  // Cari user dengan filter privasi (non-teman tanpa email)
  async searchUsers(callerId: string, query: SearchUsersQueryDto) {
    const page = query.page ?? 1;
    const limit = query.limit ?? 10;
    const rawQ = (query.q ?? '').trim();
    const q = rawQ.startsWith('@') ? rawQ.slice(1).trim() : rawQ;

    const where: Prisma.UserWhereInput = {
      id: { not: callerId },
      isSuspended: false,
      ...(q
        ? {
            OR: [
              { username: { contains: q, mode: 'insensitive' } },
              { name: { contains: q, mode: 'insensitive' } },
              { email: { contains: q, mode: 'insensitive' } },
            ],
          }
        : {}),
    };

    const [total, users, friendships] = await Promise.all([
      this.prisma.user.count({ where }),
      this.prisma.user.findMany({
        where,
        orderBy: { username: 'asc' },
        skip: (page - 1) * limit,
        take: limit,
        select: {
          id: true,
          name: true,
          username: true,
          email: true,
          avatarPath: true,
        },
      }),
      this.prisma.friendship.findMany({
        where: {
          status: FriendshipStatus.ACCEPTED,
          OR: [{ requesterId: callerId }, { addresseeId: callerId }],
        },
        select: { requesterId: true, addresseeId: true },
      }),
    ]);

    const friendIds = new Set(
      friendships.map((f) =>
        f.requesterId === callerId ? f.addresseeId : f.requesterId,
      ),
    );

    const lowerQ = q.toLowerCase();
    const rankedUsers = lowerQ
      ? [...users].sort((a, b) => {
          const score = (u: { username: string; name: string }) => {
            const un = u.username.toLowerCase();
            const nm = u.name.toLowerCase();
            if (un === lowerQ || nm === lowerQ) return 0;
            if (un.startsWith(lowerQ)) return 1;
            if (nm.startsWith(lowerQ)) return 2;
            return 3;
          };
          return score(a) - score(b) || a.username.localeCompare(b.username);
        })
      : users;

    // Privacy rule: non-friends ONLY expose id, name, username, avatarPath (never email).
    const data = rankedUsers.map((u) => {
      if (friendIds.has(u.id)) {
        return {
          id: u.id,
          name: u.name,
          username: u.username,
          avatarPath: u.avatarPath,
          email: u.email,
        };
      }
      return {
        id: u.id,
        name: u.name,
        username: u.username,
        avatarPath: u.avatarPath,
      };
    });

    return {
      data,
      meta: buildPaginationMeta(page, limit, total),
    };
  }

  // Perbarui nama dan username user sambil cek keunikan
  async updateProfile(userId: string, dto: UpdateProfileDto) {
    if (dto.username) {
      const taken = await this.prisma.user.findFirst({
        where: {
          username: { equals: dto.username, mode: 'insensitive' },
          id: { not: userId },
        },
        select: { id: true },
      });
      if (taken) {
        throw new ConflictException('Username sudah digunakan.');
      }
    }

    if (dto.name !== undefined) {
      const nameTaken = await this.prisma.user.findFirst({
        where: {
          name: { equals: dto.name.trim(), mode: 'insensitive' },
          id: { not: userId },
        },
        select: { id: true },
      });
      if (nameTaken) {
        throw new ConflictException('Nama sudah digunakan.');
      }
    }

    try {
      const updated = await this.prisma.user.update({
        where: { id: userId },
        data: {
          ...(dto.name !== undefined ? { name: dto.name } : {}),
          ...(dto.username !== undefined ? { username: dto.username } : {}),
        },
      });

      return { user: this.authService.toSafeUser(updated) };
    } catch (err) {
      if (
        err instanceof Prisma.PrismaClientKnownRequestError &&
        err.code === 'P2002'
      ) {
        throw new ConflictException('Nama atau username sudah digunakan.');
      }
      throw err;
    }
  }

  // Validasi dan simpan avatar baru lalu hapus file lama
  async updateAvatar(userId: string, file?: Express.Multer.File) {
    if (!file) {
      throw new BadRequestException('File avatar wajib diunggah.');
    }

    const relativePath = validateSavedImageOrDelete(file, 'avatars');

    const current = await this.prisma.user.findUnique({
      where: { id: userId },
      select: { avatarPath: true },
    });
    if (!current) {
      safeDeleteRelativeUpload(relativePath);
      throw new NotFoundException('Pengguna tidak ditemukan.');
    }

    const updated = await this.prisma.user.update({
      where: { id: userId },
      data: { avatarPath: relativePath },
    });

    // Clean up replaced avatar after DB update succeeds.
    if (current.avatarPath && current.avatarPath !== relativePath) {
      safeDeleteRelativeUpload(current.avatarPath);
    }

    return { user: this.authService.toSafeUser(updated) };
  }
}
