import {
  ConflictException,
  Injectable,
  UnauthorizedException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { JwtService } from '@nestjs/jwt';
import * as bcrypt from 'bcryptjs';
import * as crypto from 'crypto';
import { CookieOptions, Response } from 'express';
import { PrismaService } from '../prisma/prisma.service';
import { LoginDto } from './dto/login.dto';
import { RegisterDto } from './dto/register.dto';

const ACCESS_TOKEN_TTL_SECONDS = 15 * 60; // 15 minutes
const REFRESH_TOKEN_TTL_SECONDS = 7 * 24 * 60 * 60; // 7 days

export interface SafeUserView {
  id: string;
  name: string;
  username: string;
  email: string;
  avatarPath: string | null;
  hasPushSubscription: boolean;
  createdAt: Date;
}

@Injectable()
export class AuthService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly jwtService: JwtService,
    private readonly configService: ConfigService,
  ) {}

  private hashToken(rawToken: string): string {
    return crypto.createHash('sha256').update(rawToken).digest('hex');
  }

  private getAccessSecret(): string {
    return this.configService.getOrThrow<string>('JWT_ACCESS_SECRET');
  }

  private getRefreshSecret(): string {
    return this.configService.getOrThrow<string>('JWT_REFRESH_SECRET');
  }

  private buildBaseCookieOptions(): CookieOptions {
    const secure = this.configService.get<string>('COOKIE_SECURE') === 'true';
    const rawSameSite = (
      this.configService.get<string>('COOKIE_SAMESITE') || 'lax'
    ).toLowerCase();
    const sameSite: 'lax' | 'strict' =
      rawSameSite === 'strict' ? 'strict' : 'lax';
    const domain = (this.configService.get<string>('COOKIE_DOMAIN') || '').trim();

    const options: CookieOptions = {
      httpOnly: true,
      secure,
      sameSite,
    };
    if (domain) {
      options.domain = domain;
    }
    return options;
  }

  private getRefreshCookiePath(): string {
    return (
      this.configService.get<string>('COOKIE_REFRESH_PATH') || '/auth'
    ).trim();
  }

  setAuthCookies(
    res: Response,
    accessToken: string,
    refreshToken: string,
  ): void {
    const base = this.buildBaseCookieOptions();

    res.cookie('access_token', accessToken, {
      ...base,
      path: '/',
      maxAge: ACCESS_TOKEN_TTL_SECONDS * 1000,
    });

    // Restrict refresh cookie strictly to auth endpoints (e.g. /auth or /api/auth behind proxy).
    res.cookie('refresh_token', refreshToken, {
      ...base,
      path: this.getRefreshCookiePath(),
      maxAge: REFRESH_TOKEN_TTL_SECONDS * 1000,
    });
  }

  clearAuthCookies(res: Response): void {
    const base = this.buildBaseCookieOptions();
    res.clearCookie('access_token', { ...base, path: '/' });
    res.clearCookie('refresh_token', {
      ...base,
      path: this.getRefreshCookiePath(),
    });
  }

  toSafeUser(user: {
    id: string;
    name: string;
    username: string;
    email: string;
    avatarPath: string | null;
    pushSubscription?: unknown;
    createdAt: Date;
  }): SafeUserView {
    return {
      id: user.id,
      name: user.name,
      username: user.username,
      email: user.email,
      avatarPath: user.avatarPath,
      hasPushSubscription: Boolean(user.pushSubscription),
      createdAt: user.createdAt,
    };
  }

  private async issueTokenPair(
    user: { id: string; email: string; username: string },
    familyId?: string,
  ): Promise<{ accessToken: string; refreshToken: string; familyId: string }> {
    const resolvedFamilyId = familyId ?? crypto.randomUUID();

    // Unique jti ensures rapid consecutive refreshes never collide on tokenHash.
    const accessToken = await this.jwtService.signAsync(
      {
        sub: user.id,
        email: user.email,
        username: user.username,
        jti: crypto.randomUUID(),
      },
      {
        secret: this.getAccessSecret(),
        expiresIn: ACCESS_TOKEN_TTL_SECONDS,
      },
    );

    const refreshToken = await this.jwtService.signAsync(
      {
        sub: user.id,
        familyId: resolvedFamilyId,
        jti: crypto.randomUUID(),
      },
      {
        secret: this.getRefreshSecret(),
        expiresIn: REFRESH_TOKEN_TTL_SECONDS,
      },
    );

    const expiresAt = new Date(Date.now() + REFRESH_TOKEN_TTL_SECONDS * 1000);
    await this.prisma.refreshToken.create({
      data: {
        userId: user.id,
        tokenHash: this.hashToken(refreshToken),
        familyId: resolvedFamilyId,
        expiresAt,
      },
    });

    return { accessToken, refreshToken, familyId: resolvedFamilyId };
  }

  async register(dto: RegisterDto, res: Response) {
    const existing = await this.prisma.user.findFirst({
      where: {
        OR: [{ email: dto.email }, { username: dto.username }],
      },
      select: { email: true, username: true },
    });

    if (existing) {
      if (existing.email === dto.email) {
        throw new ConflictException('Email sudah terdaftar.');
      }
      throw new ConflictException('Username sudah digunakan.');
    }

    const passwordHash = await bcrypt.hash(dto.password, 10);

    const user = await this.prisma.user.create({
      data: {
        name: dto.name,
        username: dto.username,
        email: dto.email,
        passwordHash,
      },
    });

    const tokens = await this.issueTokenPair(user);
    this.setAuthCookies(res, tokens.accessToken, tokens.refreshToken);

    return { user: this.toSafeUser(user) };
  }

  async login(dto: LoginDto, res: Response) {
    const user = await this.prisma.user.findUnique({
      where: { email: dto.email },
    });

    if (!user) {
      throw new UnauthorizedException('Email atau password salah.');
    }

    const passwordMatches = await bcrypt.compare(dto.password, user.passwordHash);
    if (!passwordMatches) {
      throw new UnauthorizedException('Email atau password salah.');
    }

    const tokens = await this.issueTokenPair(user);
    this.setAuthCookies(res, tokens.accessToken, tokens.refreshToken);

    return { user: this.toSafeUser(user) };
  }

  async refresh(rawRefreshToken: string | undefined, res: Response) {
    if (!rawRefreshToken) {
      throw new UnauthorizedException('Refresh token tidak ditemukan.');
    }

    let payload: { sub: string; familyId: string };
    try {
      payload = await this.jwtService.verifyAsync(rawRefreshToken, {
        secret: this.getRefreshSecret(),
      });
    } catch {
      this.clearAuthCookies(res);
      throw new UnauthorizedException('Refresh token tidak valid atau kedaluwarsa.');
    }

    const tokenHash = this.hashToken(rawRefreshToken);
    const existing = await this.prisma.refreshToken.findUnique({
      where: { tokenHash },
      include: { user: true },
    });

    if (!existing) {
      this.clearAuthCookies(res);
      throw new UnauthorizedException('Refresh token tidak dikenali.');
    }

    // Reuse detection: presenting an already-rotated/revoked token indicates
    // token theft, so immediately revoke the entire login family.
    if (existing.revoked) {
      await this.prisma.refreshToken.updateMany({
        where: { familyId: existing.familyId },
        data: { revoked: true },
      });
      this.clearAuthCookies(res);
      throw new UnauthorizedException(
        'Sesi tidak valid karena token sudah pernah dipakai. Silakan login ulang.',
      );
    }

    if (existing.expiresAt <= new Date() || existing.userId !== payload.sub) {
      this.clearAuthCookies(res);
      throw new UnauthorizedException('Refresh token sudah kedaluwarsa.');
    }

    // Rotate refresh token atomically: revoke old token and issue fresh pair in same family.
    const nextAccessToken = await this.jwtService.signAsync(
      {
        sub: existing.user.id,
        email: existing.user.email,
        username: existing.user.username,
        jti: crypto.randomUUID(),
      },
      {
        secret: this.getAccessSecret(),
        expiresIn: ACCESS_TOKEN_TTL_SECONDS,
      },
    );

    const nextRefreshToken = await this.jwtService.signAsync(
      {
        sub: existing.user.id,
        familyId: existing.familyId,
        jti: crypto.randomUUID(),
      },
      {
        secret: this.getRefreshSecret(),
        expiresIn: REFRESH_TOKEN_TTL_SECONDS,
      },
    );

    const nextExpiresAt = new Date(
      Date.now() + REFRESH_TOKEN_TTL_SECONDS * 1000,
    );

    await this.prisma.$transaction([
      this.prisma.refreshToken.update({
        where: { id: existing.id },
        data: { revoked: true },
      }),
      this.prisma.refreshToken.create({
        data: {
          userId: existing.user.id,
          tokenHash: this.hashToken(nextRefreshToken),
          familyId: existing.familyId,
          expiresAt: nextExpiresAt,
        },
      }),
    ]);

    this.setAuthCookies(res, nextAccessToken, nextRefreshToken);
    return { user: this.toSafeUser(existing.user) };
  }

  async logout(rawRefreshToken: string | undefined, res: Response) {
    if (rawRefreshToken) {
      const tokenHash = this.hashToken(rawRefreshToken);
      const record = await this.prisma.refreshToken.findUnique({
        where: { tokenHash },
      });
      if (record) {
        await this.prisma.refreshToken.updateMany({
          where: { familyId: record.familyId },
          data: { revoked: true },
        });
      }
    }

    this.clearAuthCookies(res);
    return { message: 'Berhasil keluar.' };
  }

  async getMe(userId: string) {
    const user = await this.prisma.user.findUnique({
      where: { id: userId },
    });
    if (!user) {
      throw new UnauthorizedException('Pengguna tidak ditemukan.');
    }
    return { user: this.toSafeUser(user) };
  }
}
