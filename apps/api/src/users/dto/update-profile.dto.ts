import { ApiPropertyOptional } from '@nestjs/swagger';
import { Transform } from 'class-transformer';
import {
  IsOptional,
  IsString,
  Matches,
  MaxLength,
  MinLength,
} from 'class-validator';
import { SanitizeText } from '../../common/utils/sanitize.util';

export class UpdateProfileDto {
  @ApiPropertyOptional({ example: 'Andi Pratama' })
  @IsOptional()
  @SanitizeText()
  @IsString()
  @MinLength(2, { message: 'Nama minimal 2 karakter.' })
  @MaxLength(100, { message: 'Nama maksimal 100 karakter.' })
  name?: string;

  @ApiPropertyOptional({ example: 'andi_p' })
  @IsOptional()
  @Transform(({ value }) =>
    typeof value === 'string' ? value.trim().toLowerCase() : value,
  )
  @IsString()
  @Matches(/^[a-z0-9_]{3,20}$/, {
    message:
      'Username harus 3-20 karakter dan hanya boleh huruf kecil, angka, atau underscore.',
  })
  username?: string;
}
