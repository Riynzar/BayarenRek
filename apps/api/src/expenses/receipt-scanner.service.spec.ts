import {
  BadGatewayException,
  BadRequestException,
  ServiceUnavailableException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import * as fs from 'fs';
import * as os from 'os';
import * as path from 'path';
import { ReceiptScannerService } from './receipt-scanner.service';

const VALID_PNG = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==',
  'base64',
);

function writeTempPng(): Express.Multer.File {
  const filePath = path.join(
    os.tmpdir(),
    `bayarenrek-scan-${Date.now()}-${Math.random().toString(16).slice(2)}.png`,
  );
  fs.writeFileSync(filePath, VALID_PNG);
  return {
    path: filePath,
    filename: path.basename(filePath),
    mimetype: 'image/png',
  } as Express.Multer.File;
}

describe('ReceiptScannerService (unit)', () => {
  const originalFetch = global.fetch;

  afterEach(() => {
    global.fetch = originalFetch;
    jest.restoreAllMocks();
  });

  it('returns deterministic mock items in OCR_MOCK=true mode and cleans up temp file', async () => {
    const config = {
      get: (k: string) => (k === 'OCR_MOCK' ? 'true' : undefined),
    } as unknown as ConfigService;

    const service = new ReceiptScannerService(config);
    const tmp = writeTempPng();

    const result = await service.scanReceiptFile(tmp);
    expect(result.items.length).toBeGreaterThan(0);
    expect(result.totalAmount).toBe(57000);
    expect(fs.existsSync(tmp.path)).toBe(false);
  });

  it('forwards image to FastAPI when OCR_MOCK=false and normalizes response', async () => {
    const config = {
      get: (k: string) => {
        if (k === 'OCR_MOCK') return 'false';
        if (k === 'OCR_SERVICE_URL') return 'http://ocr.local:8000';
        return undefined;
      },
    } as unknown as ConfigService;

    global.fetch = jest.fn().mockResolvedValue({
      ok: true,
      status: 200,
      json: async () => ({
        items: [{ name: 'Bakso', quantity: 2, price: 15000 }],
        totalAmount: 30000,
      }),
    }) as unknown as typeof fetch;

    const service = new ReceiptScannerService(config);
    const tmp = writeTempPng();

    const result = await service.scanReceiptFile(tmp);
    expect(result).toEqual({
      items: [{ name: 'Bakso', quantity: 2, price: 15000 }],
      totalAmount: 30000,
    });
    expect(fs.existsSync(tmp.path)).toBe(false);
  });

  it('throws 503 when OCR service is busy and 502 on upstream failure', async () => {
    const config = {
      get: (k: string) => (k === 'OCR_MOCK' ? 'false' : 'http://ocr.local:8000'),
    } as unknown as ConfigService;
    const service = new ReceiptScannerService(config);

    global.fetch = jest.fn().mockResolvedValue({
      ok: false,
      status: 503,
    }) as unknown as typeof fetch;

    await expect(service.scanReceiptFile(writeTempPng())).rejects.toThrow(
      ServiceUnavailableException,
    );

    global.fetch = jest.fn().mockRejectedValue(new Error('timeout')) as unknown as typeof fetch;
    await expect(service.scanReceiptFile(writeTempPng())).rejects.toThrow(
      BadGatewayException,
    );

    await expect(service.scanReceiptFile(undefined)).rejects.toThrow(
      BadRequestException,
    );
  });
});
