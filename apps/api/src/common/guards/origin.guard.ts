import {
  CanActivate,
  ExecutionContext,
  ForbiddenException,
  Injectable,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Request } from 'express';

const SAFE_METHODS = new Set(['GET', 'HEAD', 'OPTIONS']);

// Guard proteksi CSRF dengan mencocokkan header Origin ke WEB_ORIGIN
/**
 * Defense-in-depth CSRF guard for cookie-authenticated state-changing requests.
 * Why: Browsers always attach the Origin header on cross-origin mutations.
 * Rejecting any non-safe request whose Origin does not match WEB_ORIGIN blocks
 * forged cross-site POST/PATCH/DELETE submissions even if SameSite were bypassed.
 */
@Injectable()
export class OriginGuard implements CanActivate {
  constructor(private readonly configService: ConfigService) {}

  // Izinkan method aman (GET/HEAD/OPTIONS) & blokir Origin asing saat mutasi
  canActivate(context: ExecutionContext): boolean {
    const req = context.switchToHttp().getRequest<Request>();
    if (SAFE_METHODS.has(req.method.toUpperCase())) {
      return true;
    }

    const originHeader = req.headers.origin;
    if (!originHeader) {
      // Non-browser clients (e.g., Supertest or server-to-server) omit Origin.
      return true;
    }

    const allowedOrigin = (
      this.configService.get<string>('WEB_ORIGIN') || 'http://localhost:3000'
    ).replace(/\/$/, '');
    const normalizedOrigin = originHeader.replace(/\/$/, '');

    if (normalizedOrigin !== allowedOrigin) {
      throw new ForbiddenException('Origin permintaan tidak diizinkan.');
    }

    return true;
  }
}
