import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { ExpenseCategory, SplitType } from '@prisma/client';
import { plainToInstance, Transform } from 'class-transformer';
import {
  ArrayMinSize,
  IsArray,
  IsEnum,
  IsInt,
  IsOptional,
  IsString,
  MaxLength,
  Min,
  MinLength,
  ValidateNested,
} from 'class-validator';
import { SanitizeText, stripHtml } from '../../common/utils/sanitize.util';

function parseOptionalInt({ value }: { value: unknown }) {
  if (value === undefined || value === null || value === '') {
    return undefined;
  }
  if (typeof value === 'number') {
    return value;
  }
  if (typeof value === 'string') {
    const trimmed = value.trim();
    if (trimmed === '') return undefined;
    return Number(trimmed);
  }
  return value;
}

function parseJsonArray({ value }: { value: unknown }) {
  if (value === undefined || value === null || value === '') {
    return undefined;
  }
  if (Array.isArray(value)) {
    return value;
  }
  if (typeof value === 'string') {
    try {
      return JSON.parse(value);
    } catch {
      return 'INVALID_JSON';
    }
  }
  return value;
}

export class ExpenseItemDto {
  @ApiProperty({ example: 'Es Kopi Susu' })
  @Transform(({ value }) => (typeof value === 'string' ? stripHtml(value) : value))
  @IsString()
  @MinLength(1, { message: 'Nama item wajib diisi.' })
  @MaxLength(120)
  name!: string;

  @ApiProperty({ example: 1 })
  @Transform(parseOptionalInt)
  @IsInt({ message: 'Jumlah item harus bilangan bulat.' })
  @Min(1, { message: 'Jumlah item minimal 1.' })
  quantity!: number;

  @ApiProperty({ example: 12000 })
  @Transform(parseOptionalInt)
  @IsInt({ message: 'Harga item harus bilangan bulat.' })
  @Min(0, { message: 'Harga item tidak boleh negatif.' })
  price!: number;

  @ApiProperty({ type: [String] })
  @IsArray({ message: 'assignedUserIds harus berupa array.' })
  @ArrayMinSize(1, { message: 'Setiap item harus memiliki minimal satu penerima.' })
  @IsString({ each: true })
  assignedUserIds!: string[];
}

export class CreateExpenseDto {
  @ApiProperty({ example: 'Makan Penyetan' })
  @SanitizeText()
  @IsString()
  @MinLength(2, { message: 'Judul pengeluaran minimal 2 karakter.' })
  @MaxLength(120)
  title!: string;

  @ApiProperty({ enum: ExpenseCategory, example: ExpenseCategory.FOOD })
  @IsEnum(ExpenseCategory, { message: 'Kategori pengeluaran tidak valid.' })
  category!: ExpenseCategory;

  @ApiProperty({ description: 'User ID of the member who paid' })
  @IsString()
  @MinLength(1, { message: 'Pembayar (paidById) wajib dipilih.' })
  paidById!: string;

  @ApiProperty({ enum: SplitType, example: SplitType.EQUAL })
  @IsEnum(SplitType, { message: 'Tipe pembagian harus EQUAL atau ITEMIZED.' })
  splitType!: SplitType;

  @ApiPropertyOptional({ example: 30000 })
  @IsOptional()
  @Transform(parseOptionalInt)
  @IsInt({ message: 'Subtotal harus bilangan bulat.' })
  @Min(0, { message: 'Subtotal tidak boleh negatif.' })
  subtotalAmount?: number;

  @ApiPropertyOptional({ default: 0, example: 3000 })
  @IsOptional()
  @Transform(parseOptionalInt)
  @IsInt({ message: 'Pajak & servis harus bilangan bulat.' })
  @Min(0, { message: 'Pajak & servis tidak boleh negatif.' })
  taxAndServiceAmount?: number = 0;

  @ApiPropertyOptional({ default: 0, example: 0 })
  @IsOptional()
  @Transform(parseOptionalInt)
  @IsInt({ message: 'Diskon harus bilangan bulat.' })
  @Min(0, { message: 'Diskon tidak boleh negatif.' })
  discountAmount?: number = 0;

  @ApiPropertyOptional({
    description: 'JSON array of participant user IDs (required for EQUAL)',
    type: [String],
  })
  @IsOptional()
  @Transform(parseJsonArray)
  @IsArray({ message: 'participantIds harus berupa array.' })
  @IsString({ each: true })
  participantIds?: string[];

  @ApiPropertyOptional({
    description: 'JSON array of items (required for ITEMIZED)',
    type: [ExpenseItemDto],
  })
  @IsOptional()
  @Transform(({ value }) => {
    const parsed = parseJsonArray({ value });
    if (!Array.isArray(parsed)) {
      return parsed;
    }
    return parsed.map((item) => plainToInstance(ExpenseItemDto, item));
  })
  @IsArray({ message: 'items harus berupa array.' })
  @ValidateNested({ each: true })
  items?: ExpenseItemDto[];
}
