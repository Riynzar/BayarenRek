import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import {
  IsDateString,
  IsOptional,
  IsString,
  MaxLength,
  MinLength,
} from 'class-validator';
import { SanitizeText } from '../../common/utils/sanitize.util';

export class CreateEventDto {
  @ApiProperty({ example: 'Makan Penyetan Cak Slamet' })
  @SanitizeText()
  @IsString()
  @MinLength(2, { message: 'Judul event minimal 2 karakter.' })
  @MaxLength(120, { message: 'Judul event maksimal 120 karakter.' })
  title!: string;

  @ApiPropertyOptional({ example: 'Makan malam bareng habis praktikum' })
  @IsOptional()
  @SanitizeText()
  @IsString()
  @MaxLength(400, { message: 'Deskripsi maksimal 400 karakter.' })
  description?: string;

  @ApiProperty({ example: '2026-12-20T12:00:00.000Z' })
  @IsDateString({}, { message: 'Tanggal event harus format ISO yang valid.' })
  eventDate!: string;
}
