import { ApiProperty } from '@nestjs/swagger';
import { Transform } from 'class-transformer';
import { IsString, Matches, MaxLength, MinLength } from 'class-validator';

export class RequestPasswordResetDto {
  @ApiProperty({ example: 'andi@demo.com atau andi' })
  @Transform(({ value }) =>
    typeof value === 'string' ? value.trim().toLowerCase() : value,
  )
  @IsString()
  @MinLength(3, { message: 'Masukkan email atau username minimal 3 karakter.' })
  @MaxLength(120)
  identifier!: string;
}

export class ResetPasswordDto {
  @ApiProperty({ example: 'andi@demo.com atau andi' })
  @Transform(({ value }) =>
    typeof value === 'string' ? value.trim().toLowerCase() : value,
  )
  @IsString()
  @MinLength(3, { message: 'Masukkan email atau username minimal 3 karakter.' })
  @MaxLength(120)
  identifier!: string;

  @ApiProperty({ example: '123456' })
  @Transform(({ value }) => (typeof value === 'string' ? value.trim() : value))
  @IsString()
  @Matches(/^\d{6}$/, {
    message: 'Kode reset harus berupa 6 digit angka.',
  })
  otpCode!: string;

  @ApiProperty({ example: 'NewPass123!' })
  @IsString()
  @MinLength(8, { message: 'Password baru minimal 8 karakter.' })
  @MaxLength(100, { message: 'Password baru maksimal 100 karakter.' })
  @Matches(/^(?=.*[A-Za-z])(?=.*\d).+$/, {
    message: 'Password baru harus mengandung minimal satu huruf dan satu angka.',
  })
  newPassword!: string;
}
