import {
  Body,
  Controller,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  Patch,
  Post,
  Query,
  UseGuards,
} from '@nestjs/common';
import { ApiCookieAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import {
  AuthUser,
  CurrentUser,
} from '../common/decorators/current-user.decorator';
import { SystemAdminGuard } from '../common/guards/system-admin.guard';
import { AdminService } from './admin.service';
import {
  AdminGroupsQueryDto,
  AdminUsersQueryDto,
  UpdateUserSuspendDto,
  UpdateUserSystemRoleDto,
} from './dto/admin-queries.dto';

// Controller dashboard khusus Admin Website (wajib JWT + SystemAdminGuard)
@ApiTags('Admin')
@ApiCookieAuth('access_token')
@UseGuards(JwtAuthGuard, SystemAdminGuard)
@Controller('admin')
export class AdminController {
  constructor(private readonly adminService: AdminService) {}

  // Ambil ringkasan statistik platform & status kesehatan layanan
  @Get('overview')
  @ApiOperation({ summary: 'Get platform-wide stats and service health (System ADMIN only)' })
  overview() {
    return this.adminService.getOverview();
  }

  // Tampilkan daftar & pencarian seluruh user platform
  @Get('users')
  @ApiOperation({ summary: 'List and search all platform users (System ADMIN only)' })
  listUsers(@Query() query: AdminUsersQueryDto) {
    return this.adminService.listUsers(query);
  }

  // Ubah role sistem user antara USER dan ADMIN website
  @Patch('users/:userId/role')
  @ApiOperation({ summary: 'Promote or demote a user system role (System ADMIN only)' })
  updateRole(
    @CurrentUser() caller: AuthUser,
    @Param('userId') targetUserId: string,
    @Body() dto: UpdateUserSystemRoleDto,
  ) {
    return this.adminService.updateUserSystemRole(
      caller.userId,
      targetUserId,
      dto,
    );
  }

  // Nonaktifkan (suspend) atau aktifkan kembali akun user
  @Patch('users/:userId/suspend')
  @ApiOperation({ summary: 'Suspend or reactivate a user account (System ADMIN only)' })
  updateSuspend(
    @CurrentUser() caller: AuthUser,
    @Param('userId') targetUserId: string,
    @Body() dto: UpdateUserSuspendDto,
  ) {
    return this.adminService.updateUserSuspend(
      caller.userId,
      targetUserId,
      dto,
    );
  }

  // Paksa cabut semua sesi login refresh token milik user
  @Post('users/:userId/revoke-sessions')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Force-revoke all refresh sessions for a user (System ADMIN only)' })
  revokeSessions(@Param('userId') targetUserId: string) {
    return this.adminService.revokeUserSessions(targetUserId);
  }

  // Pantau daftar seluruh grup beserta ringkasan event & nominal
  @Get('groups')
  @ApiOperation({ summary: 'Monitor all groups across the website (System ADMIN only)' })
  listGroups(@Query() query: AdminGroupsQueryDto) {
    return this.adminService.listAllGroups(query);
  }

  // Picu manual cron job pengingat utang dari panel admin
  @Post('reminders/trigger')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Manually trigger debt reminder cron scan (System ADMIN only)' })
  triggerReminders() {
    return this.adminService.triggerDebtReminders();
  }
}
