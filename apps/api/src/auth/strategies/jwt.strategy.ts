import {
  ForbiddenException,
  Injectable,
  UnauthorizedException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { PassportStrategy } from '@nestjs/passport';
import { Request } from 'express';
import { Strategy } from 'passport-jwt';
import { AuthUser } from '../../common/decorators/current-user.decorator';
import { PrismaService } from '../../prisma/prisma.service';

export interface AccessTokenPayload {
  sub: string;
  email: string;
  username: string;
  jti: string;
}

// Ambil access_token JWT langsung dari cookie httpOnly request
function extractAccessTokenFromCookie(req: Request): string | null {
  if (req && req.cookies && typeof req.cookies.access_token === 'string') {
    return req.cookies.access_token;
  }
  return null;
}

// Strategi Passport JWT buat verifikasi login & status akun aktif
@Injectable()
export class JwtStrategy extends PassportStrategy(Strategy, 'jwt') {
  // Setup ekstraktor JWT dari cookie & secret key verifikasi
  constructor(
    configService: ConfigService,
    private readonly prisma: PrismaService,
  ) {
    const secret = configService.get<string>('JWT_ACCESS_SECRET');
    if (!secret) {
      throw new Error('JWT_ACCESS_SECRET is not configured');
    }
    super({
      jwtFromRequest: extractAccessTokenFromCookie,
      ignoreExpiration: false,
      secretOrKey: secret,
    });
  }

  // Validasi payload JWT ke DB & tolak jika user disuspend
  async validate(payload: AccessTokenPayload): Promise<AuthUser> {
    if (!payload?.sub) {
      throw new UnauthorizedException('Token tidak valid.');
    }
    const account = await this.prisma.user.findUnique({
      where: { id: payload.sub },
      select: { id: true, email: true, username: true, isSuspended: true },
    });
    if (!account) {
      throw new UnauthorizedException('Pengguna tidak ditemukan.');
    }
    if (account.isSuspended) {
      throw new ForbiddenException(
        'Akun kamu sedang dinonaktifkan oleh admin website.',
      );
    }
    return {
      userId: account.id,
      email: account.email,
      username: account.username,
    };
  }
}
