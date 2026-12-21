import { ApiPropertyOptional } from '@nestjs/swagger';
import { IsOptional, IsString } from 'class-validator';
import { PaginationQueryDto } from '../../common/utils/pagination.util';

export class ListGroupsQueryDto extends PaginationQueryDto {
  @ApiPropertyOptional({ description: 'Search groups by name or description' })
  @IsOptional()
  @IsString()
  q?: string;
}
