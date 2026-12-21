import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import {
  IsInt,
  IsOptional,
  IsString,
  MaxLength,
  Min,
  MinLength,
} from 'class-validator';
import { SanitizeText } from '../../common/utils/sanitize.util';

export class CreateOffsetSettlementDto {
  @ApiProperty({ description: 'Event where the caller owes the counterparty' })
  @IsString()
  @MinLength(1, { message: 'sourceEventId wajib diisi.' })
  sourceEventId!: string;

  @ApiProperty({ description: 'Event where the counterparty owes the caller' })
  @IsString()
  @MinLength(1, { message: 'targetEventId wajib diisi.' })
  targetEventId!: string;

  @ApiProperty({ description: 'Counterparty user ID' })
  @IsString()
  @MinLength(1, { message: 'counterpartyUserId wajib diisi.' })
  counterpartyUserId!: string;

  @ApiProperty({ example: 13000 })
  @IsInt({ message: 'Nominal offset harus bilangan bulat.' })
  @Min(1, { message: 'Nominal offset minimal Rp1.' })
  amount!: number;

  @ApiPropertyOptional({ example: 'Potong utang makan kemarin ya rek' })
  @IsOptional()
  @SanitizeText()
  @IsString()
  @MaxLength(300)
  note?: string;
}
