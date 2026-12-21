import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Transform } from 'class-transformer';
import { IsOptional, IsString, MaxLength, MinLength } from 'class-validator';

export class LoginDto {
  @ApiPropertyOptional({
    example: 'andi@demo.com atau andi',
    description: 'Email atau username pengguna (boleh diawali @).',
  })
  @IsOptional()
  @Transform(({ value }) =>
    typeof value === 'string' ? value.trim().toLowerCase() : value,
  )
  @IsString()
  @MinLength(3, { message: 'Masukkan email atau username minimal 3 karakter.' })
  @MaxLength(120)
  identifier?: string;

  @ApiPropertyOptional({
    example: 'andi@demo.com',
    description: 'Alias kompatibel untuk email atau username.',
  })
  @IsOptional()
  @Transform(({ value }) =>
    typeof value === 'string' ? value.trim().toLowerCase() : value,
  )
  @IsString()
  @MinLength(3, { message: 'Masukkan email atau username minimal 3 karakter.' })
  @MaxLength(120)
  email?: string;

  @ApiProperty({ example: 'Password123!' })
  @IsString()
  @MinLength(1, { message: 'Password wajib diisi.' })
  password!: string;
}
