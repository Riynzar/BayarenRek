import {
  BadGatewayException,
  BadRequestException,
  Injectable,
  ServiceUnavailableException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import * as fs from 'fs';
import * as path from 'path';
import {
  safeDeleteAbsoluteFile,
  validateSavedImageOrDelete,
} from '../common/uploads/file-validation.util';

export interface ScannedReceiptItem {
  name: string;
  quantity: number;
  price: number;
}

export interface ScannedReceiptResult {
  items: ScannedReceiptItem[];
  totalAmount: number;
}

const OCR_REQUEST_TIMEOUT_MS = 90_000;

@Injectable()
export class ReceiptScannerService {
  constructor(private readonly configService: ConfigService) {}

  // Validasi foto struk, kirim ke layanan OCR, lalu hapus file sementara
  async scanReceiptFile(
    file?: Express.Multer.File,
  ): Promise<ScannedReceiptResult> {
    if (!file) {
      throw new BadRequestException('File foto struk wajib diunggah.');
    }

    // Validate magic bytes first (deletes file on failure and throws 400).
    validateSavedImageOrDelete(file, 'receipts');

    try {
      const mockMode =
        (this.configService.get<string>('OCR_MOCK') || 'true').toLowerCase() ===
        'true';

      if (mockMode) {
        return {
          items: [
            { name: 'Es Kopi Susu Gula Aren', quantity: 1, price: 18000 },
            { name: 'Nasi Goreng Jawa', quantity: 1, price: 24000 },
            { name: 'Kentang Goreng Share', quantity: 1, price: 15000 },
          ],
          totalAmount: 57000,
        };
      }

      const ocrBaseUrl = (
        this.configService.get<string>('OCR_SERVICE_URL') ||
        'http://localhost:8000'
      ).replace(/\/$/, '');

      const buffer = fs.readFileSync(file.path);
      const blob = new Blob([buffer], {
        type: file.mimetype || 'image/jpeg',
      });
      const formData = new FormData();
      formData.append('file', blob, path.basename(file.filename));

      const response = await fetch(`${ocrBaseUrl}/scan`, {
        method: 'POST',
        body: formData,
        signal: AbortSignal.timeout(OCR_REQUEST_TIMEOUT_MS),
      });

      if (response.status === 429 || response.status === 503) {
        throw new ServiceUnavailableException(
          'Layanan scan struk sedang sibuk. Tunggu sebentar lalu coba lagi ya.',
        );
      }

      if (!response.ok) {
        throw new BadGatewayException(
          'Gagal membaca struk. Pastikan foto struk cukup jelas atau isi manual.',
        );
      }

      const data = (await response.json()) as {
        items?: Array<{ name?: unknown; quantity?: unknown; price?: unknown }>;
        totalAmount?: unknown;
      };

      const items: ScannedReceiptItem[] = Array.isArray(data?.items)
        ? data.items
            .map((it) => ({
              name: String(it.name ?? '').trim(),
              quantity: Math.max(1, Math.round(Number(it.quantity) || 1)),
              price: Math.max(0, Math.round(Number(it.price) || 0)),
            }))
            .filter((it) => it.name.length > 0)
        : [];

      const computedSum = items.reduce(
        (sum, it) => sum + it.quantity * it.price,
        0,
      );
      const totalAmount =
        typeof data?.totalAmount === 'number' && data.totalAmount > 0
          ? Math.round(data.totalAmount)
          : computedSum;

      return { items, totalAmount };
    } catch (err) {
      if (
        err instanceof BadRequestException ||
        err instanceof ServiceUnavailableException ||
        err instanceof BadGatewayException
      ) {
        throw err;
      }
      throw new BadGatewayException(
        'Layanan OCR tidak merespons atau timeout. Silakan coba lagi atau input manual.',
      );
    } finally {
      // Always remove temporary scan file so disk doesn't fill with unattached previews.
      safeDeleteAbsoluteFile(file.path);
    }
  }
}
