import {
  CanActivate,
  ExecutionContext,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { GroupRole } from '@prisma/client';
import { PrismaService } from '../../prisma/prisma.service';
import { AuthUser } from '../decorators/current-user.decorator';

// Guard khusus admin grup buat kelola grup & anggota
/**
 * Restricts group management routes (update/delete group, add/remove members)
 * to members with the ADMIN role.
 */
@Injectable()
export class GroupAdminGuard implements CanActivate {
  constructor(private readonly prisma: PrismaService) {}

  // Cek apakah user login berstatus ADMIN di grup terkait
  async canActivate(context: ExecutionContext): Promise<boolean> {
    const req = context.switchToHttp().getRequest();
    const user = req.user as AuthUser | undefined;
    const groupId: string | undefined = req.params?.groupId;

    if (!user || !groupId) {
      return false;
    }

    const group = await this.prisma.group.findUnique({
      where: { id: groupId },
      select: { id: true },
    });
    if (!group) {
      throw new NotFoundException('Grup tidak ditemukan.');
    }

    const membership = await this.prisma.groupMember.findUnique({
      where: { groupId_userId: { groupId, userId: user.userId } },
    });
    if (!membership || membership.role !== GroupRole.ADMIN) {
      throw new ForbiddenException(
        'Hanya admin grup yang bisa melakukan tindakan ini.',
      );
    }

    req.groupMembership = membership;
    return true;
  }
}
