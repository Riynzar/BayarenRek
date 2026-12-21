import { ApiProperty } from '@nestjs/swagger';
import { Transform } from 'class-transformer';
import {
  IsEmail,
  IsString,
  Matches,
  MaxLength,
  MinLength,
} from 'class-validator';
import { SanitizeText } from '../../common/utils/sanitize.util';

export class RegisterDto {
  @ApiProperty({ example: 'Raka Saputra' })
  @SanitizeText()
  @IsString()
  @MinLength(2, { message: 'Nama minimal 2 karakter.' })
  @MaxLength(100, { message: 'Nama maksimal 100 karakter.' })
  name!: string;

  @ApiProperty({ example: 'raka_s' })
  @Transform(({ value }) =>
    typeof value === 'string' ? value.trim().toLowerCase() : value,
  )
  @IsString()
  @Matches(/^[a-z0-9_]{3,20}$/, {
    message:
      'Username harus 3-20 karakter dan hanya boleh huruf kecil, angka, atau underscore.',
  })
  username!: string;

  @ApiProperty({ example: 'raka@demo.com' })
  @Transform(({ value }) =>
    typeof value === 'string' ? value.trim().toLowerCase() : value,
  )
  @IsEmail({}, { message: 'Format email tidak valid.' })
  email!: string;

  @ApiProperty({ example: 'Password123!' })
  @IsString()
  @MinLength(8, { message: 'Password minimal 8 karakter.' })
  @MaxLength(100, { message: 'Password maksimal 100 karakter.' })
  @Matches(/^(?=.*[A-Za-z])(?=.*\d).+$/, {
    message: 'Password harus mengandung minimal satu huruf dan satu angka.',
  })
  password!: string;

  @ApiProperty({ example: '123456' })
  @Transform(({ value }) => (typeof value === 'string' ? value.trim() : value))
  @IsString()
  @Matches(/^\d{6}$/, {
    message: 'Kode verifikasi harus berupa 6 digit angka.',
  })
  otpCode!: string;
}
