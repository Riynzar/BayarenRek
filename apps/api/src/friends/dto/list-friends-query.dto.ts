import { ApiPropertyOptional } from '@nestjs/swagger';
import { IsIn, IsOptional, IsString } from 'class-validator';
import { PaginationQueryDto } from '../../common/utils/pagination.util';

export class ListFriendsQueryDto extends PaginationQueryDto {
  @ApiPropertyOptional({ description: 'Filter friends by name, username, or email' })
  @IsOptional()
  @IsString()
  q?: string;

  @ApiPropertyOptional({
    enum: ['ACCEPTED', 'PENDING_INCOMING', 'PENDING_OUTGOING'],
    default: 'ACCEPTED',
  })
  @IsOptional()
  @IsIn(['ACCEPTED', 'PENDING_INCOMING', 'PENDING_OUTGOING'])
  status?: 'ACCEPTED' | 'PENDING_INCOMING' | 'PENDING_OUTGOING' = 'ACCEPTED';
}
