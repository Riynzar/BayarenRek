import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  HttpException,
  HttpStatus,
  Injectable,
  ServiceUnavailableException,
  UnauthorizedException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { JwtService } from '@nestjs/jwt';
import { Prisma, SystemRole } from '@prisma/client';
import * as bcrypt from 'bcryptjs';
import * as crypto from 'crypto';
import { CookieOptions, Response } from 'express';
import { MailService } from '../notifications/mail.service';
import { PrismaService } from '../prisma/prisma.service';
import {
  RequestPasswordResetDto,
  ResetPasswordDto,
} from './dto/forgot-password.dto';
import { LoginDto } from './dto/login.dto';
import { RegisterDto } from './dto/register.dto';
import { RequestRegisterOtpDto } from './dto/request-register-otp.dto';

// Konfigurasi masa berlaku token JWT dan aturan cooldown OTP
const ACCESS_TOKEN_TTL_SECONDS = 15 * 60; // 15 minutes
const REFRESH_TOKEN_TTL_SECONDS = 7 * 24 * 60 * 60; // 7 days
const OTP_TTL_SECONDS = 10 * 60; // 10 minutes
const OTP_RESEND_COOLDOWN_SECONDS = 60; // 60 seconds
const OTP_MAX_ATTEMPTS = 5;

export interface SafeUserView {
  id: string;
  name: string;
  username: string;
  email: string;
  systemRole: SystemRole;
  avatarPath: string | null;
  hasPushSubscription: boolean;
  createdAt: Date;
}

// Service logika autentikasi, OTP email, & rotasi refresh token
@Injectable()
export class AuthService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly jwtService: JwtService,
    private readonly configService: ConfigService,
    private readonly mailService: MailService,
  ) {}

  // Hash refresh token pakai SHA-256 sebelum disimpan ke DB
  private hashToken(rawToken: string): string {
    return crypto.createHash('sha256').update(rawToken).digest('hex');
  }

  // Hash kode OTP pakai HMAC-SHA256 biar aman di DB
  private hashOtp(email: string, code: string): string {
    return crypto
      .createHmac('sha256', this.getAccessSecret())
      .update(`${email.trim().toLowerCase()}:${code.trim()}`)
      .digest('hex');
  }

  // Bandingkan hash secara constant-time biar kebal timing attack
  private isHashEqual(expectedHex: string, actualHex: string): boolean {
    const expected = Buffer.from(expectedHex, 'hex');
    const actual = Buffer.from(actualHex, 'hex');
    if (expected.length !== actual.length) {
      return false;
    }
    return crypto.timingSafeEqual(expected, actual);
  }

  // Escape karakter HTML buat cegah injeksi di template email
  private escapeHtml(raw: string): string {
    return raw
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  // Ambil secret key JWT untuk access token dari env
  private getAccessSecret(): string {
    return this.configService.getOrThrow<string>('JWT_ACCESS_SECRET');
  }

  // Ambil secret key JWT untuk refresh token dari env
  private getRefreshSecret(): string {
    return this.configService.getOrThrow<string>('JWT_REFRESH_SECRET');
  }

  // Susun opsi keamanan cookie httpOnly, Secure, dan SameSite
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

  // Ambil path khusus cookie refresh token (default /auth)
  private getRefreshCookiePath(): string {
    return (
      this.configService.get<string>('COOKIE_REFRESH_PATH') || '/auth'
    ).trim();
  }

  // Pasang cookie access_token & refresh_token httpOnly ke response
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

  // Hapus cookie access_token & refresh_token saat logout/sesi batal
  clearAuthCookies(res: Response): void {
    const base = this.buildBaseCookieOptions();
    res.clearCookie('access_token', { ...base, path: '/' });
    res.clearCookie('refresh_token', {
      ...base,
      path: this.getRefreshCookiePath(),
    });
  }

  // Filter data user biar passwordHash tidak ikut terkirim ke client
  toSafeUser(user: {
    id: string;
    name: string;
    username: string;
    email: string;
    systemRole?: SystemRole;
    avatarPath: string | null;
    pushSubscription?: unknown;
    createdAt: Date;
  }): SafeUserView {
    return {
      id: user.id,
      name: user.name,
      username: user.username,
      email: user.email,
      systemRole: user.systemRole ?? SystemRole.USER,
      avatarPath: user.avatarPath,
      hasPushSubscription: Boolean(user.pushSubscription),
      createdAt: user.createdAt,
    };
  }

  // Terbitkan pasangan JWT access & refresh token lalu simpan ke DB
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

  // Cek keunikan email, username, dan nama sebelum pendaftaran
  private async assertUniqueUserIdentity(params: {
    email: string;
    username: string;
    name?: string;
  }): Promise<void> {
    const trimmedName = params.name?.trim();
    const existing = await this.prisma.user.findFirst({
      where: {
        OR: [
          { email: { equals: params.email, mode: 'insensitive' } },
          { username: { equals: params.username, mode: 'insensitive' } },
          ...(trimmedName
            ? [{ name: { equals: trimmedName, mode: 'insensitive' as const } }]
            : []),
        ],
      },
      select: { email: true, username: true, name: true },
    });

    if (!existing) {
      return;
    }

    if (existing.email.toLowerCase() === params.email.toLowerCase()) {
      throw new ConflictException('Email sudah terdaftar.');
    }
    if (existing.username.toLowerCase() === params.username.toLowerCase()) {
      throw new ConflictException('Username sudah digunakan.');
    }
    throw new ConflictException('Nama sudah digunakan.');
  }

  // Buat OTP daftar 6 digit (dengan cooldown) lalu kirim ke SMTP
  async requestRegisterOtp(dto: RequestRegisterOtpDto) {
    await this.assertUniqueUserIdentity({
      email: dto.email,
      username: dto.username,
      name: dto.name,
    });

    const now = new Date();
    const latestCode = await this.prisma.emailVerificationCode.findFirst({
      where: { email: dto.email },
      orderBy: { createdAt: 'desc' },
    });

    if (latestCode) {
      const elapsedMs = now.getTime() - latestCode.createdAt.getTime();
      const cooldownMs = OTP_RESEND_COOLDOWN_SECONDS * 1000;
      if (elapsedMs < cooldownMs) {
        const remainingSeconds = Math.ceil((cooldownMs - elapsedMs) / 1000);
        throw new HttpException(
          `Tunggu ${remainingSeconds} detik sebelum meminta kode verifikasi baru.`,
          HttpStatus.TOO_MANY_REQUESTS,
        );
      }
    }

    const code = crypto.randomInt(0, 1_000_000).toString().padStart(6, '0');
    const expiresAt = new Date(now.getTime() + OTP_TTL_SECONDS * 1000);

    // Invalidate any previous unconsumed OTPs so only the newest code is valid.
    await this.prisma.emailVerificationCode.updateMany({
      where: { email: dto.email, consumedAt: null },
      data: { consumedAt: now },
    });

    const createdRecord = await this.prisma.emailVerificationCode.create({
      data: {
        email: dto.email,
        codeHash: this.hashOtp(dto.email, code),
        expiresAt,
      },
    });

    const greetingName = dto.name?.trim() || 'Rek';
    const safeName = this.escapeHtml(greetingName);
    const expiryMinutes = Math.round(OTP_TTL_SECONDS / 60);

    const sent = await this.mailService.sendMail({
      to: dto.email,
      subject: 'Kode Verifikasi Daftar BayarenRek!',
      text: [
        `Halo ${greetingName}!`,
        '',
        `Kode verifikasi pendaftaran BayarenRek! kamu adalah: ${code}`,
        '',
        `Kode ini berlaku selama ${expiryMinutes} menit. Jangan bagikan kode ini ke siapa pun.`,
        'Jika kamu tidak merasa mendaftar di BayarenRek!, abaikan saja email ini.',
        '',
        'BayarenRek! | Tak Talangi Sek, Tapi Bayaren Rek!',
      ].join('\n'),
      html: `
        <div style="font-family: 'Segoe UI', Arial, sans-serif; max-width: 520px; margin: 0 auto; padding: 24px; background: #FFFDF7; color: #18181B;">
          <div style="border: 2px solid #18181B; border-radius: 16px; background: #FFFFFF; padding: 24px; box-shadow: 4px 4px 0 #18181B;">
            <div style="display: inline-block; background: #FFE156; border: 2px solid #18181B; border-radius: 999px; padding: 4px 12px; font-weight: 800; font-size: 13px; margin-bottom: 14px;">
              BayarenRek!
            </div>
            <h2 style="margin: 0 0 8px 0; font-size: 20px;">Halo ${safeName}!</h2>
            <p style="margin: 0 0 18px 0; font-size: 14px; color: #3F3F46; line-height: 1.5;">
              Masukkan kode verifikasi 6 digit berikut untuk menyelesaikan pendaftaran akun <strong>BayarenRek!</strong> kamu:
            </p>
            <div style="background: #F4FCE3; border: 2px solid #18181B; border-radius: 12px; padding: 16px; text-align: center; margin-bottom: 18px;">
              <span style="font-family: ui-monospace, SFMono-Regular, Menlo, monospace; font-size: 32px; font-weight: 900; letter-spacing: 0.3em; color: #18181B;">
                ${code}
              </span>
            </div>
            <p style="margin: 0 0 8px 0; font-size: 13px; color: #52525B;">
              Kode ini berlaku selama <strong>${expiryMinutes} menit</strong>. Jangan bagikan kode ini ke siapa pun.
            </p>
            <p style="margin: 0; font-size: 12px; color: #71717A;">
              Kalau kamu tidak merasa mendaftar di BayarenRek!, abaikan saja email ini.
            </p>
          </div>
          <p style="text-align: center; font-size: 12px; color: #71717A; margin-top: 14px;">
            BayarenRek! · Tak Talangi Sek, Tapi Bayaren Rek!
          </p>
        </div>
      `,
    });

    if (!sent) {
      await this.prisma.emailVerificationCode.delete({
        where: { id: createdRecord.id },
      });
      throw new ServiceUnavailableException(
        'Gagal mengirim kode verifikasi ke email. Coba lagi beberapa saat.',
      );
    }

    return {
      message: 'Kode verifikasi 6 digit telah dikirim ke email kamu.',
      email: dto.email,
      expiresInSeconds: OTP_TTL_SECONDS,
      cooldownSeconds: OTP_RESEND_COOLDOWN_SECONDS,
    };
  }

  // Validasi OTP daftar, simpan akun baru, & langsung login
  async register(dto: RegisterDto, res: Response) {
    await this.assertUniqueUserIdentity({
      email: dto.email,
      username: dto.username,
      name: dto.name,
    });

    const now = new Date();
    const verification = await this.prisma.emailVerificationCode.findFirst({
      where: { email: dto.email, consumedAt: null },
      orderBy: { createdAt: 'desc' },
    });

    if (!verification) {
      throw new BadRequestException(
        'Kode verifikasi belum diminta atau sudah terpakai. Silakan kirim kode ke email terlebih dahulu.',
      );
    }

    if (verification.expiresAt <= now) {
      throw new BadRequestException(
        'Kode verifikasi sudah kedaluwarsa. Silakan kirim ulang kode baru.',
      );
    }

    if (verification.attempts >= OTP_MAX_ATTEMPTS) {
      throw new BadRequestException(
        'Terlalu banyak percobaan kode salah. Silakan kirim ulang kode baru.',
      );
    }

    const candidateHash = this.hashOtp(dto.email, dto.otpCode);
    if (!this.isHashEqual(verification.codeHash, candidateHash)) {
      const nextAttempts = verification.attempts + 1;
      await this.prisma.emailVerificationCode.update({
        where: { id: verification.id },
        data: { attempts: nextAttempts },
      });
      const remaining = OTP_MAX_ATTEMPTS - nextAttempts;
      throw new BadRequestException(
        remaining <= 0
          ? 'Kode verifikasi salah dan batas percobaan habis. Silakan kirim ulang kode baru.'
          : `Kode verifikasi salah. Sisa percobaan: ${remaining}x.`,
      );
    }

    const passwordHash = await bcrypt.hash(dto.password, 10);

    let user;
    try {
      user = await this.prisma.$transaction(async (tx) => {
        const consumed = await tx.emailVerificationCode.updateMany({
          where: { id: verification.id, consumedAt: null },
          data: { consumedAt: new Date() },
        });
        if (consumed.count !== 1) {
          throw new BadRequestException(
            'Kode verifikasi sudah digunakan. Silakan kirim ulang kode baru.',
          );
        }

        return tx.user.create({
          data: {
            name: dto.name,
            username: dto.username,
            email: dto.email,
            passwordHash,
          },
        });
      });
    } catch (err) {
      if (
        err instanceof Prisma.PrismaClientKnownRequestError &&
        err.code === 'P2002'
      ) {
        throw new ConflictException(
          'Nama, username, atau email sudah digunakan.',
        );
      }
      throw err;
    }

    const tokens = await this.issueTokenPair(user);
    this.setAuthCookies(res, tokens.accessToken, tokens.refreshToken);

    return { user: this.toSafeUser(user) };
  }

  // Cari akun berdasarkan email atau username (case-insensitive)
  private async findUserByIdentifier(rawIdentifier: string) {
    const cleaned = rawIdentifier.trim().toLowerCase().replace(/^@/, '');
    if (!cleaned) {
      return null;
    }
    return this.prisma.user.findFirst({
      where: cleaned.includes('@')
        ? { email: { equals: cleaned, mode: 'insensitive' } }
        : { username: { equals: cleaned, mode: 'insensitive' } },
    });
  }

  // Verifikasi akun, status suspend, & password bcrypt lalu login
  async login(dto: LoginDto, res: Response) {
    const rawIdentifier = (dto.identifier || dto.email || '').trim();
    if (!rawIdentifier) {
      throw new BadRequestException('Email atau username wajib diisi.');
    }

    const user = await this.findUserByIdentifier(rawIdentifier);

    if (!user) {
      throw new UnauthorizedException('Email/username atau password salah.');
    }

    if (user.isSuspended) {
      throw new ForbiddenException(
        'Akun kamu sedang dinonaktifkan oleh admin website.',
      );
    }

    const passwordMatches = await bcrypt.compare(dto.password, user.passwordHash);
    if (!passwordMatches) {
      throw new UnauthorizedException('Email/username atau password salah.');
    }

    const tokens = await this.issueTokenPair(user);
    this.setAuthCookies(res, tokens.accessToken, tokens.refreshToken);

    return { user: this.toSafeUser(user) };
  }

  // Buat OTP lupa password & kirim email tanpa bocorkan status akun
  async requestPasswordResetOtp(dto: RequestPasswordResetDto) {
    const genericResponse = {
      message:
        'Jika akun terdaftar, kode reset password 6 digit telah dikirim ke email akunmu.',
      expiresInSeconds: OTP_TTL_SECONDS,
      cooldownSeconds: OTP_RESEND_COOLDOWN_SECONDS,
    };

    const user = await this.findUserByIdentifier(dto.identifier);
    if (!user) {
      return genericResponse;
    }

    const now = new Date();
    const latestCode = await this.prisma.passwordResetCode.findFirst({
      where: { userId: user.id },
      orderBy: { createdAt: 'desc' },
    });

    if (latestCode) {
      const elapsedMs = now.getTime() - latestCode.createdAt.getTime();
      const cooldownMs = OTP_RESEND_COOLDOWN_SECONDS * 1000;
      if (elapsedMs < cooldownMs) {
        const remainingSeconds = Math.ceil((cooldownMs - elapsedMs) / 1000);
        throw new HttpException(
          `Tunggu ${remainingSeconds} detik sebelum meminta kode reset baru.`,
          HttpStatus.TOO_MANY_REQUESTS,
        );
      }
    }

    const code = crypto.randomInt(0, 1_000_000).toString().padStart(6, '0');
    const expiresAt = new Date(now.getTime() + OTP_TTL_SECONDS * 1000);

    await this.prisma.passwordResetCode.updateMany({
      where: { userId: user.id, consumedAt: null },
      data: { consumedAt: now },
    });

    const createdRecord = await this.prisma.passwordResetCode.create({
      data: {
        userId: user.id,
        email: user.email,
        codeHash: this.hashOtp(`reset:${user.id}`, code),
        expiresAt,
      },
    });

    const safeName = this.escapeHtml(user.name || 'Rek');
    const expiryMinutes = Math.round(OTP_TTL_SECONDS / 60);

    const sent = await this.mailService.sendMail({
      to: user.email,
      subject: 'Kode Reset Password BayarenRek!',
      text: [
        `Halo ${user.name || 'Rek'}!`,
        '',
        `Kode reset password BayarenRek! kamu adalah: ${code}`,
        '',
        `Kode ini berlaku selama ${expiryMinutes} menit. Jangan bagikan kode ini ke siapa pun.`,
        'Jika kamu tidak meminta reset password, abaikan email ini karena akunmu tetap aman.',
        '',
        'BayarenRek! | Tak Talangi Sek, Tapi Bayaren Rek!',
      ].join('\n'),
      html: `
        <div style="font-family: 'Segoe UI', Arial, sans-serif; max-width: 520px; margin: 0 auto; padding: 24px; background: #FAF9F6; color: #1E293B;">
          <div style="border: 2px solid #1E293B; border-radius: 16px; background: #FFFFFF; padding: 24px; box-shadow: 4px 4px 0 #1E293B;">
            <div style="display: inline-block; background: #FDE047; border: 2px solid #1E293B; border-radius: 999px; padding: 4px 12px; font-weight: 800; font-size: 13px; margin-bottom: 14px;">
              BayarenRek!
            </div>
            <h2 style="margin: 0 0 8px 0; font-size: 20px;">Reset Password</h2>
            <p style="margin: 0 0 18px 0; font-size: 14px; color: #334155; line-height: 1.55;">
              Halo ${safeName}, masukkan kode 6 digit berikut untuk mengatur ulang password akun <strong>BayarenRek!</strong> (@${this.escapeHtml(user.username)}) kamu:
            </p>
            <div style="background: #FEF2F2; border: 2px solid #1E293B; border-radius: 12px; padding: 16px; text-align: center; margin-bottom: 18px;">
              <span style="font-family: ui-monospace, SFMono-Regular, Menlo, monospace; font-size: 32px; font-weight: 900; letter-spacing: 0.3em; color: #1E293B;">
                ${code}
              </span>
            </div>
            <p style="margin: 0 0 8px 0; font-size: 13px; color: #475569;">
              Kode berlaku selama <strong>${expiryMinutes} menit</strong>. Jangan bagikan kode ini ke siapa pun.
            </p>
            <p style="margin: 0; font-size: 12px; color: #64748B;">
              Jika kamu tidak merasa meminta reset password, abaikan saja email ini karena password lamamu tidak berubah.
            </p>
          </div>
          <p style="text-align: center; font-size: 12px; color: #64748B; margin-top: 14px;">
            BayarenRek! &middot; Tak Talangi Sek, Tapi Bayaren Rek!
          </p>
        </div>
      `,
    });

    if (!sent) {
      await this.prisma.passwordResetCode.delete({
        where: { id: createdRecord.id },
      });
      throw new ServiceUnavailableException(
        'Gagal mengirim kode reset password ke email. Coba lagi beberapa saat.',
      );
    }

    return genericResponse;
  }

  // Validasi OTP reset, update password baru, & cabut semua sesi
  async resetPassword(dto: ResetPasswordDto) {
    const user = await this.findUserByIdentifier(dto.identifier);
    if (!user) {
      throw new BadRequestException(
        'Kode reset tidak valid atau sudah kedaluwarsa. Silakan minta kode baru.',
      );
    }

    const now = new Date();
    const record = await this.prisma.passwordResetCode.findFirst({
      where: { userId: user.id, consumedAt: null },
      orderBy: { createdAt: 'desc' },
    });

    if (!record) {
      throw new BadRequestException(
        'Kode reset belum diminta atau sudah terpakai. Silakan kirim kode reset terlebih dahulu.',
      );
    }

    if (record.expiresAt <= now) {
      throw new BadRequestException(
        'Kode reset sudah kedaluwarsa. Silakan minta kode reset baru.',
      );
    }

    if (record.attempts >= OTP_MAX_ATTEMPTS) {
      throw new BadRequestException(
        'Terlalu banyak percobaan kode salah. Silakan kirim ulang kode reset baru.',
      );
    }

    const candidateHash = this.hashOtp(`reset:${user.id}`, dto.otpCode);
    if (!this.isHashEqual(record.codeHash, candidateHash)) {
      const nextAttempts = record.attempts + 1;
      await this.prisma.passwordResetCode.update({
        where: { id: record.id },
        data: { attempts: nextAttempts },
      });
      const remaining = OTP_MAX_ATTEMPTS - nextAttempts;
      throw new BadRequestException(
        remaining <= 0
          ? 'Kode reset salah dan batas percobaan habis. Silakan kirim ulang kode baru.'
          : `Kode reset salah. Sisa percobaan: ${remaining}x.`,
      );
    }

    const nextPasswordHash = await bcrypt.hash(dto.newPassword, 10);

    await this.prisma.$transaction(async (tx) => {
      const consumed = await tx.passwordResetCode.updateMany({
        where: { id: record.id, consumedAt: null },
        data: { consumedAt: new Date() },
      });
      if (consumed.count !== 1) {
        throw new BadRequestException(
          'Kode reset sudah digunakan. Silakan minta kode baru.',
        );
      }

      await tx.user.update({
        where: { id: user.id },
        data: { passwordHash: nextPasswordHash },
      });

      // Security best practice: revoke all existing refresh token sessions on password reset.
      await tx.refreshToken.updateMany({
        where: { userId: user.id, revoked: false },
        data: { revoked: true },
      });
    });

    return {
      message: 'Password berhasil diperbarui! Silakan masuk dengan password barumu.',
    };
  }

  // Rotasi refresh token + deteksi token bekas dipakai ulang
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

    if (existing.user.isSuspended) {
      this.clearAuthCookies(res);
      throw new ForbiddenException(
        'Akun kamu sedang dinonaktifkan oleh admin website.',
      );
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

  // Cabut semua token satu sesi login & bersihkan cookie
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

  // Ambil data profil terbaru user aktif & cek status suspend
  async getMe(userId: string) {
    const user = await this.prisma.user.findUnique({
      where: { id: userId },
    });
    if (!user) {
      throw new UnauthorizedException('Pengguna tidak ditemukan.');
    }
    if (user.isSuspended) {
      throw new ForbiddenException(
        'Akun kamu sedang dinonaktifkan oleh admin website.',
      );
    }
    return { user: this.toSafeUser(user) };
  }
}
