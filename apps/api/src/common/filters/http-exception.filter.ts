import {
  ArgumentsHost,
  Catch,
  ExceptionFilter,
  HttpException,
  HttpStatus,
} from '@nestjs/common';
import { Response } from 'express';

// Filter exception global biar format error API & Multer 413 konsisten
/**
 * Ensures every error response uses the consistent contract:
 * { statusCode, message, error }.
 */
@Catch()
export class GlobalHttpExceptionFilter implements ExceptionFilter {
  // Tangkap semua error HTTP/Multer/500 lalu kirim JSON terstandar
  catch(exception: unknown, host: ArgumentsHost) {
    const ctx = host.switchToHttp();
    const response = ctx.getResponse<Response>();

    if (exception instanceof HttpException) {
      const status = exception.getStatus();
      const body = exception.getResponse();

      if (typeof body === 'string') {
        return response.status(status).json({
          statusCode: status,
          message: body,
          error: HttpStatus[status] || 'Error',
        });
      }

      const obj = body as Record<string, unknown>;
      return response.status(status).json({
        statusCode: (obj.statusCode as number) ?? status,
        message: obj.message ?? exception.message,
        error: (obj.error as string) ?? HttpStatus[status] ?? 'Error',
      });
    }

    // Handle Multer payload-too-large errors consistently as 413
    const err = exception as { code?: string; message?: string };
    if (err?.code === 'LIMIT_FILE_SIZE') {
      return response.status(HttpStatus.PAYLOAD_TOO_LARGE).json({
        statusCode: HttpStatus.PAYLOAD_TOO_LARGE,
        message: 'Ukuran file maksimal 2MB.',
        error: 'Payload Too Large',
      });
    }

    return response.status(HttpStatus.INTERNAL_SERVER_ERROR).json({
      statusCode: HttpStatus.INTERNAL_SERVER_ERROR,
      message: 'Terjadi kesalahan pada server.',
      error: 'Internal Server Error',
    });
  }
}
