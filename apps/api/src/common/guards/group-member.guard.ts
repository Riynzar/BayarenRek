import {
  CanActivate,
  ExecutionContext,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { PrismaService } from '../../prisma/prisma.service';
import { AuthUser } from '../decorators/current-user.decorator';

// Guard cek keanggotaan grup (dukung param :groupId atau :eventId)
/**
 * Verifies the authenticated caller belongs to the target group.
 * Supports routes with either :groupId or :eventId path params.
 */
@Injectable()
export class GroupMemberGuard implements CanActivate {
  constructor(private readonly prisma: PrismaService) {}

  // Verifikasi user tercatat sebagai anggota grup atau event terkait
  async canActivate(context: ExecutionContext): Promise<boolean> {
    const req = context.switchToHttp().getRequest();
    const user = req.user as AuthUser | undefined;
    if (!user) {
      return false;
    }

    let groupId: string | undefined = req.params?.groupId;

    if (!groupId && req.params?.eventId) {
      const event = await this.prisma.event.findUnique({
        where: { id: req.params.eventId },
        select: { id: true, groupId: true },
      });
      if (!event) {
        throw new NotFoundException('Event tidak ditemukan.');
      }
      groupId = event.groupId;
    }

    if (!groupId) {
      return true;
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
    if (!membership) {
      throw new ForbiddenException('Kamu bukan anggota grup ini.');
    }

    req.groupMembership = membership;
    return true;
  }
}
