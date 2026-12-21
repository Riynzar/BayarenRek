import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { SystemRole } from '@prisma/client';
import { Type } from 'class-transformer';
import {
  IsBoolean,
  IsEnum,
  IsIn,
  IsInt,
  IsOptional,
  IsString,
  Max,
  Min,
} from 'class-validator';

export class AdminUsersQueryDto {
  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  q?: string;

  @ApiPropertyOptional({ enum: ['ALL', 'USER', 'ADMIN'] })
  @IsOptional()
  @IsIn(['ALL', 'USER', 'ADMIN'])
  role?: 'ALL' | 'USER' | 'ADMIN';

  @ApiPropertyOptional({ enum: ['ALL', 'ACTIVE', 'SUSPENDED'] })
  @IsOptional()
  @IsIn(['ALL', 'ACTIVE', 'SUSPENDED'])
  status?: 'ALL' | 'ACTIVE' | 'SUSPENDED';

  @ApiPropertyOptional({ default: 1 })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  page?: number;

  @ApiPropertyOptional({ default: 10 })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(50)
  limit?: number;
}

export class AdminGroupsQueryDto {
  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  q?: string;

  @ApiPropertyOptional({ default: 1 })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  page?: number;

  @ApiPropertyOptional({ default: 10 })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(50)
  limit?: number;
}

export class UpdateUserSystemRoleDto {
  @ApiProperty({ enum: SystemRole })
  @IsEnum(SystemRole, { message: 'Role sistem harus USER atau ADMIN.' })
  systemRole!: SystemRole;
}

export class UpdateUserSuspendDto {
  @ApiProperty({ example: true })
  @IsBoolean({ message: 'isSuspended harus bernilai boolean.' })
  isSuspended!: boolean;
}
