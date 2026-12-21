import { Transform } from 'class-transformer';

/**
 * Trims surrounding whitespace and strips HTML tags from user-entered text
 * fields (name, title, description, note) to prevent stored XSS payloads.
 */
export function stripHtml(value: string): string {
  return value.replace(/<[^>]*>/g, '').trim();
}

export function SanitizeText(): PropertyDecorator {
  return Transform(({ value }) => {
    if (typeof value !== 'string') {
      return value;
    }
    return stripHtml(value);
  });
}
