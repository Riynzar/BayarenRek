import { ApiPropertyOptional } from '@nestjs/swagger';
import { ExpenseCategory } from '@prisma/client';
import { IsEnum, IsOptional, IsString } from 'class-validator';
import { PaginationQueryDto } from '../../common/utils/pagination.util';

export class ListExpensesQueryDto extends PaginationQueryDto {
  @ApiPropertyOptional({ description: 'Search by expense title' })
  @IsOptional()
  @IsString()
  q?: string;

  @ApiPropertyOptional({ enum: ExpenseCategory })
  @IsOptional()
  @IsEnum(ExpenseCategory)
  category?: ExpenseCategory;

  @ApiPropertyOptional({ description: 'Filter by payer userId' })
  @IsOptional()
  @IsString()
  paidById?: string;
}
