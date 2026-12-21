import { BadRequestException } from '@nestjs/common';
import * as fs from 'fs';
import * as os from 'os';
import * as path from 'path';
import {
  detectImageTypeFromBuffer,
  validateSavedImageOrDelete,
} from './file-validation.util';

describe('file-validation.util', () => {
  it('detects valid JPEG, PNG, and WEBP magic bytes', () => {
    const jpeg = Buffer.from([0xff, 0xd8, 0xff, 0xe0, 0x00, 0x10]);
    const png = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
    const webp = Buffer.concat([
      Buffer.from('RIFF', 'ascii'),
      Buffer.from([0x24, 0x00, 0x00, 0x00]),
      Buffer.from('WEBP', 'ascii'),
    ]);

    expect(detectImageTypeFromBuffer(jpeg)).toBe('image/jpeg');
    expect(detectImageTypeFromBuffer(png)).toBe('image/png');
    expect(detectImageTypeFromBuffer(webp)).toBe('image/webp');
    expect(detectImageTypeFromBuffer(Buffer.from('hello world'))).toBeNull();
  });

  it('deletes spoofed file when magic bytes do not match an image', () => {
    const tmpFile = path.join(os.tmpdir(), `bayarenrek-fake-${Date.now()}.jpg`);
    fs.writeFileSync(tmpFile, 'not a real image');

    const fakeMulterFile = {
      path: tmpFile,
      filename: path.basename(tmpFile),
      mimetype: 'image/jpeg',
    } as Express.Multer.File;

    expect(() => validateSavedImageOrDelete(fakeMulterFile, 'avatars')).toThrow(
      BadRequestException,
    );
    expect(fs.existsSync(tmpFile)).toBe(false);
  });
});
