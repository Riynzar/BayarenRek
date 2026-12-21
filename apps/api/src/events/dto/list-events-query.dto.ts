import { ApiPropertyOptional } from '@nestjs/swagger';
import { EventStatus } from '@prisma/client';
import { IsDateString, IsEnum, IsOptional, IsString } from 'class-validator';
import { PaginationQueryDto } from '../../common/utils/pagination.util';

export class ListEventsQueryDto extends PaginationQueryDto {
  @ApiPropertyOptional({ description: 'Search event title or description' })
  @IsOptional()
  @IsString()
  q?: string;

  @ApiPropertyOptional({ enum: EventStatus })
  @IsOptional()
  @IsEnum(EventStatus)
  status?: EventStatus;

  @ApiPropertyOptional({ description: 'Filter eventDate >= from (ISO date)' })
  @IsOptional()
  @IsDateString()
  from?: string;

  @ApiPropertyOptional({ description: 'Filter eventDate <= to (ISO date)' })
  @IsOptional()
  @IsDateString()
  to?: string;
}
