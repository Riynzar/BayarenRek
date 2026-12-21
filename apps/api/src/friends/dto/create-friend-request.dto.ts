import { ApiPropertyOptional } from '@nestjs/swagger';
import { IsOptional, IsString } from 'class-validator';

export class CreateFriendRequestDto {
  @ApiPropertyOptional({ description: 'Target user ID' })
  @IsOptional()
  @IsString()
  addresseeId?: string;

  @ApiPropertyOptional({ description: 'Exact username or email of target user' })
  @IsOptional()
  @IsString()
  identifier?: string;
}
