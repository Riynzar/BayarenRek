import { BadRequestException } from '@nestjs/common';
import * as fs from 'fs';
import * as path from 'path';
import * as crypto from 'crypto';
import { diskStorage } from 'multer';
import { MulterOptions } from '@nestjs/platform-express/multer/interfaces/multer-options.interface';

export type UploadFolder = 'receipts' | 'proofs' | 'avatars';

// Batas ukuran file upload (2MB) & whitelist format gambar
export const MAX_UPLOAD_SIZE_BYTES = 2 * 1024 * 1024; // 2MB

const ALLOWED_MIME_TO_EXT: Record<string, string> = {
  'image/jpeg': '.jpg',
  'image/png': '.png',
  'image/webp': '.webp',
};

const ALLOWED_EXTENSIONS = new Set(['.jpg', '.jpeg', '.png', '.webp']);

// Ambil direktori root penyimpanan upload (env UPLOAD_DIR / default)
export function getUploadRoot(): string {
  // Store uploads under apps/api/uploads (or override via UPLOAD_DIR env)
  return path.resolve(process.env.UPLOAD_DIR || path.join(process.cwd(), 'uploads'));
}

// Pastikan subfolder upload (receipts/proofs/avatars) sudah ada di disk
export function ensureUploadFolder(folder: UploadFolder): string {
  const targetDir = path.join(getUploadRoot(), folder);
  fs.mkdirSync(targetDir, { recursive: true });
  return targetDir;
}

// Konfigurasi Multer: nama UUID acak, limit 2MB, & filter ekstensi
/**
 * Builds Multer options for a given upload folder:
 * - Random UUID filename (never trusts client filename)
 * - 2MB size cap (exceeding triggers 413 in GlobalHttpExceptionFilter)
 * - Extension & MIME whitelist (non-matching triggers 400)
 */
export function createImageUploadOptions(folder: UploadFolder): MulterOptions {
  return {
    storage: diskStorage({
      destination: (_req, _file, cb) => {
        const dir = ensureUploadFolder(folder);
        cb(null, dir);
      },
      filename: (_req, file, cb) => {
        const ext = ALLOWED_MIME_TO_EXT[file.mimetype] || '.bin';
        cb(null, `${crypto.randomUUID()}${ext}`);
      },
    }),
    limits: {
      fileSize: MAX_UPLOAD_SIZE_BYTES,
    },
    fileFilter: (_req, file, cb) => {
      const ext = path.extname(file.originalname || '').toLowerCase();
      const mimeAllowed = Boolean(ALLOWED_MIME_TO_EXT[file.mimetype]);
      const extAllowed = ext === '' || ALLOWED_EXTENSIONS.has(ext);

      if (!mimeAllowed || !extAllowed) {
        return cb(
          new BadRequestException(
            'Format file tidak didukung. Gunakan JPG, JPEG, PNG, atau WEBP.',
          ),
          false,
        );
      }

      return cb(null, true);
    },
  };
}

// Deteksi tipe asli gambar (JPG/PNG/WEBP) dari 12 byte magic bytes
/**
 * Inspects the first 12 bytes of a saved file to confirm its actual binary
 * signature matches an allowed image format (JPEG, PNG, or WEBP).
 * Why: Clients can easily spoof file extensions and Content-Type headers.
 */
export function detectImageTypeFromBuffer(
  header: Buffer,
): 'image/jpeg' | 'image/png' | 'image/webp' | null {
  if (header.length >= 3 && header[0] === 0xff && header[1] === 0xd8 && header[2] === 0xff) {
    return 'image/jpeg';
  }

  if (
    header.length >= 8 &&
    header[0] === 0x89 &&
    header[1] === 0x50 &&
    header[2] === 0x4e &&
    header[3] === 0x47 &&
    header[4] === 0x0d &&
    header[5] === 0x0a &&
    header[6] === 0x1a &&
    header[7] === 0x0a
  ) {
    return 'image/png';
  }

  if (
    header.length >= 12 &&
    header.subarray(0, 4).toString('ascii') === 'RIFF' &&
    header.subarray(8, 12).toString('ascii') === 'WEBP'
  ) {
    return 'image/webp';
  }

  return null;
}

// Validasi magic bytes gambar biar file palsu langsung ditolak & dihapus
/**
 * Validates magic bytes on disk and deletes the uploaded file immediately if
 * validation fails so invalid/spoofed payloads never linger on disk.
 */
export function validateSavedImageOrDelete(
  file: Express.Multer.File,
  folder: UploadFolder,
): string {
  const fd = fs.openSync(file.path, 'r');
  const header = Buffer.alloc(12);
  try {
    const bytesRead = fs.readSync(fd, header, 0, 12, 0);
    const detected = detectImageTypeFromBuffer(header.subarray(0, bytesRead));
    if (!detected) {
      safeDeleteAbsoluteFile(file.path);
      throw new BadRequestException(
        'Isi file bukan gambar yang valid (JPG, PNG, atau WEBP).',
      );
    }
    return `${folder}/${file.filename}`;
  } catch (err) {
    if (err instanceof BadRequestException) {
      throw err;
    }
    safeDeleteAbsoluteFile(file.path);
    throw new BadRequestException('Gagal memverifikasi file gambar.');
  } finally {
    fs.closeSync(fd);
  }
}

// Resolusi path file upload yang aman anti directory traversal (../)
export function resolveSafeUploadPath(relativePath: string): string | null {
  const root = getUploadRoot();
  const normalized = path.normalize(relativePath).replace(/^(\.\.(\/|\\|$))+/, '');
  const fullPath = path.resolve(root, normalized);
  if (!fullPath.startsWith(root + path.sep)) {
    return null;
  }
  return fullPath;
}

// Hapus file upload dari path relatif secara aman
export function safeDeleteRelativeUpload(relativePath?: string | null): void {
  if (!relativePath) {
    return;
  }
  const fullPath = resolveSafeUploadPath(relativePath);
  if (fullPath) {
    safeDeleteAbsoluteFile(fullPath);
  }
}

// Hapus file absolut di disk tanpa melempar error jika sudah hilang
export function safeDeleteAbsoluteFile(filePath: string): void {
  try {
    if (fs.existsSync(filePath)) {
      fs.unlinkSync(filePath);
    }
  } catch {
    // Ignore cleanup errors on already-removed files
  }
}

// Tentukan header MIME Content-Type gambar dari ekstensi file
export function getContentTypeFromPath(relativePath: string): string {
  const ext = path.extname(relativePath).toLowerCase();
  switch (ext) {
    case '.png':
      return 'image/png';
    case '.webp':
      return 'image/webp';
    default:
      return 'image/jpeg';
  }
}
