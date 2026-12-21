import {
  CanActivate,
  ExecutionContext,
  ForbiddenException,
  Injectable,
} from '@nestjs/common';
import { SystemRole } from '@prisma/client';
import { AuthUser } from '../decorators/current-user.decorator';
import { PrismaService } from '../../prisma/prisma.service';

// Guard proteksi panel khusus Admin Website (systemRole = ADMIN)
@Injectable()
export class SystemAdminGuard implements CanActivate {
  constructor(private readonly prisma: PrismaService) {}

  // Cek ke DB apakah user aktif & punya role ADMIN website
  async canActivate(context: ExecutionContext): Promise<boolean> {
    const req = context.switchToHttp().getRequest<{ user?: AuthUser }>();
    const userId = req.user?.userId;
    if (!userId) {
      throw new ForbiddenException('Akses ditolak. Khusus Admin Website.');
    }

    const account = await this.prisma.user.findUnique({
      where: { id: userId },
      select: { systemRole: true, isSuspended: true },
    });

    if (!account || account.isSuspended) {
      throw new ForbiddenException(
        'Akun kamu sedang dinonaktifkan oleh admin website.',
      );
    }

    if (account.systemRole !== SystemRole.ADMIN) {
      throw new ForbiddenException('Akses ditolak. Khusus Admin Website.');
    }

    return true;
  }
}
