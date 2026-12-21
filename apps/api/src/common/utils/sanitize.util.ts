import { Transform } from 'class-transformer';

// Hapus tag HTML & spasi pinggir dari teks buat cegah XSS
/**
 * Trims surrounding whitespace and strips HTML tags from user-entered text
 * fields (name, title, description, note) to prevent stored XSS payloads.
 */
export function stripHtml(value: string): string {
  return value.replace(/<[^>]*>/g, '').trim();
}

// Decorator DTO @SanitizeText() buat bersihkan input string otomatis
export function SanitizeText(): PropertyDecorator {
  return Transform(({ value }) => {
    if (typeof value !== 'string') {
      return value;
    }
    return stripHtml(value);
  });
}
