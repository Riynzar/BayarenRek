import { INestApplication, ValidationPipe } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { NestExpressApplication } from '@nestjs/platform-express';
import cookieParser from 'cookie-parser';
import helmet from 'helmet';
import { GlobalHttpExceptionFilter } from './common/filters/http-exception.filter';

// Konfigurasi global middleware, CORS, Helmet, dan validasi DTO
/**
 * Shared bootstrap configuration used by both main.ts and E2E tests
 * so integration tests exercise identical security headers, validation,
 * cookie parsing, and error formatting.
 */
export function configureApp(app: INestApplication): void {
  const expressApp = app as NestExpressApplication;
  const configService = app.get(ConfigService);

  // Trust 1 proxy hop (e.g., Caddy in production) so Secure cookies and
  // throttler client IPs work accurately without allowing header spoofing.
  expressApp.set('trust proxy', 1);

  // Pasang security headers Helmet biar aman tapi gambar tetap bisa diload
  app.use(
    helmet({
      // Allow protected images (receipts, proofs, avatars) to render in <img> tags
      // across subdomains sharing the same registrable domain (app.<d> -> api.<d>).
      crossOriginResourcePolicy: { policy: 'same-site' },
    }),
  );

  // Parser cookie buat baca access_token & refresh_token httpOnly
  app.use(cookieParser());

  const webOrigin =
    configService.get<string>('WEB_ORIGIN') || 'http://localhost:3000';

  // Izinkan CORS dari frontend WEB_ORIGIN beserta pengiriman cookie
  app.enableCors({
    origin: webOrigin,
    credentials: true,
  });

  // Validasi & sanitasi otomatis semua input DTO secara ketat
  app.useGlobalPipes(
    new ValidationPipe({
      whitelist: true,
      forbidNonWhitelisted: true,
      transform: true,
      transformOptions: { enableImplicitConversion: false },
    }),
  );

  // Filter error global biar format respon error selalu seragam
  app.useGlobalFilters(new GlobalHttpExceptionFilter());
}
