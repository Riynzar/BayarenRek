import { ApiPropertyOptional } from '@nestjs/swagger';
import { IsOptional, IsString } from 'class-validator';

export class AddGroupMemberDto {
  @ApiPropertyOptional({
    description: 'User ID of an accepted friend to add',
  })
  @IsOptional()
  @IsString()
  userId?: string;

  @ApiPropertyOptional({
    description: 'Exact username or email of any existing registered user',
  })
  @IsOptional()
  @IsString()
  identifier?: string;
}
