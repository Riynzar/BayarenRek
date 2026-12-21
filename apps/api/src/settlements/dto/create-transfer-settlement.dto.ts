import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Transform } from 'class-transformer';
import {
  IsInt,
  IsOptional,
  IsString,
  MaxLength,
  Min,
  MinLength,
} from 'class-validator';
import { SanitizeText } from '../../common/utils/sanitize.util';

export class CreateTransferSettlementDto {
  @ApiProperty({ description: 'Creditor user ID receiving the payment' })
  @IsString()
  @MinLength(1, { message: 'Penerima pembayaran (toUserId) wajib diisi.' })
  toUserId!: string;

  @ApiProperty({ example: 15000 })
  @Transform(({ value }) =>
    typeof value === 'string' && value.trim() !== '' ? Number(value) : value,
  )
  @IsInt({ message: 'Nominal pelunasan harus bilangan bulat.' })
  @Min(1, { message: 'Nominal pelunasan minimal Rp1.' })
  amount!: number;

  @ApiPropertyOptional({ example: 'Sudah transfer via QRIS ya rek' })
  @IsOptional()
  @SanitizeText()
  @IsString()
  @MaxLength(300)
  note?: string;
}
