import {
  Body,
  Controller,
  Get,
  HttpCode,
  HttpStatus,
  Post,
  Req,
  Res,
  UseGuards,
} from '@nestjs/common';
import { ApiCookieAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { Throttle } from '@nestjs/throttler';
import { Request, Response } from 'express';
import {
  AuthUser,
  CurrentUser,
} from '../common/decorators/current-user.decorator';
import { AuthService } from './auth.service';
import {
  RequestPasswordResetDto,
  ResetPasswordDto,
} from './dto/forgot-password.dto';
import { LoginDto } from './dto/login.dto';
import { RegisterDto } from './dto/register.dto';
import { RequestRegisterOtpDto } from './dto/request-register-otp.dto';
import { JwtAuthGuard } from './guards/jwt-auth.guard';

// Controller endpoint autentikasi (daftar, login, OTP, refresh, logout)
@ApiTags('Auth')
@Controller('auth')
export class AuthController {
  constructor(private readonly authService: AuthService) {}

  // Kirim kode OTP 6 digit ke email buat verifikasi daftar
  @Post('register/request-otp')
  @HttpCode(HttpStatus.OK)
  @Throttle({ default: { limit: 10, ttl: 60_000 } })
  @ApiOperation({
    summary: 'Send a 6-digit email verification OTP before creating an account',
  })
  requestRegisterOtp(@Body() dto: RequestRegisterOtpDto) {
    return this.authService.requestRegisterOtp(dto);
  }

  // Verifikasi OTP, buat akun baru, & pasang cookie login
  @Post('register')
  @Throttle({ default: { limit: 30, ttl: 60_000 } })
  @ApiOperation({
    summary: 'Verify email OTP, register a new user, and set httpOnly auth cookies',
  })
  register(
    @Body() dto: RegisterDto,
    @Res({ passthrough: true }) res: Response,
  ) {
    return this.authService.register(dto, res);
  }

  // Login pakai email/username dan password lalu set cookie
  @Post('login')
  @HttpCode(HttpStatus.OK)
  @Throttle({ default: { limit: 30, ttl: 60_000 } })
  @ApiOperation({ summary: 'Login with email or username and password' })
  login(@Body() dto: LoginDto, @Res({ passthrough: true }) res: Response) {
    return this.authService.login(dto, res);
  }

  // Kirim OTP 6 digit ke email buat reset password lupa
  @Post('forgot-password/request-otp')
  @HttpCode(HttpStatus.OK)
  @Throttle({ default: { limit: 10, ttl: 60_000 } })
  @ApiOperation({
    summary: 'Send a 6-digit password reset OTP to the registered email for an email or username',
  })
  requestPasswordResetOtp(@Body() dto: RequestPasswordResetDto) {
    return this.authService.requestPasswordResetOtp(dto);
  }

  // Verifikasi OTP reset, ganti password baru, & cabut sesi lama
  @Post('forgot-password/reset')
  @HttpCode(HttpStatus.OK)
  @Throttle({ default: { limit: 20, ttl: 60_000 } })
  @ApiOperation({
    summary: 'Verify password reset OTP, update password, and revoke existing refresh tokens',
  })
  resetPassword(@Body() dto: ResetPasswordDto) {
    return this.authService.resetPassword(dto);
  }

  // Rotasi refresh token dan terbitkan access_token cookie baru
  @Post('refresh')
  @HttpCode(HttpStatus.OK)
  @Throttle({ default: { limit: 40, ttl: 60_000 } })
  @ApiOperation({ summary: 'Rotate refresh token and issue new access cookie' })
  refresh(
    @Req() req: Request,
    @Res({ passthrough: true }) res: Response,
  ) {
    const rawRefreshToken = req.cookies?.refresh_token as string | undefined;
    return this.authService.refresh(rawRefreshToken, res);
  }

  // Cabut keluarga refresh token & hapus cookie login
  @Post('logout')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Revoke refresh token family and clear auth cookies' })
  logout(
    @Req() req: Request,
    @Res({ passthrough: true }) res: Response,
  ) {
    const rawRefreshToken = req.cookies?.refresh_token as string | undefined;
    return this.authService.logout(rawRefreshToken, res);
  }

  // Ambil profil user yang lagi login dari cookie JWT
  @Get('me')
  @UseGuards(JwtAuthGuard)
  @ApiCookieAuth('access_token')
  @ApiOperation({ summary: 'Get authenticated user profile' })
  me(@CurrentUser() user: AuthUser) {
    return this.authService.getMe(user.userId);
  }
}
