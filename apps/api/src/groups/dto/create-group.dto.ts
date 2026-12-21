import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { IsOptional, IsString, MaxLength, MinLength } from 'class-validator';
import { SanitizeText } from '../../common/utils/sanitize.util';

export class CreateGroupDto {
  @ApiProperty({ example: 'Anak Kos' })
  @SanitizeText()
  @IsString()
  @MinLength(2, { message: 'Nama grup minimal 2 karakter.' })
  @MaxLength(80, { message: 'Nama grup maksimal 80 karakter.' })
  name!: string;

  @ApiPropertyOptional({ example: 'Patungan makan dan kopi bareng rek!' })
  @IsOptional()
  @SanitizeText()
  @IsString()
  @MaxLength(300, { message: 'Deskripsi maksimal 300 karakter.' })
  description?: string;
}
