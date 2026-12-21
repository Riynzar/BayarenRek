import {
  Body,
  Controller,
  Delete,
  Get,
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
import { ListNotificationsQueryDto } from './dto/list-notifications-query.dto';
import { SavePushSubscriptionDto } from './dto/save-push-subscription.dto';
import { NotificationsService } from './notifications.service';

// Controller endpoint notifikasi in-app & langganan Web Push
@ApiTags('Notifications')
@ApiCookieAuth('access_token')
@UseGuards(JwtAuthGuard)
@Controller('notifications')
export class NotificationsController {
  constructor(private readonly notificationsService: NotificationsService) {}

  // Ambil daftar notifikasi user pakai filter tipe/status & paginasi
  @Get()
  @ApiOperation({
    summary: 'List user notifications with type/isRead filters and pagination',
  })
  list(
    @CurrentUser() user: AuthUser,
    @Query() query: ListNotificationsQueryDto,
  ) {
    return this.notificationsService.listNotifications(user.userId, query);
  }

  // Tandai semua notifikasi milik user sebagai sudah dibaca
  @Patch('read-all')
  @ApiOperation({ summary: 'Mark all notifications as read' })
  markAllRead(@CurrentUser() user: AuthUser) {
    return this.notificationsService.markAllRead(user.userId);
  }

  // Tandai satu notifikasi tertentu sebagai sudah dibaca
  @Patch(':id/read')
  @ApiOperation({ summary: 'Mark a single notification as read' })
  markRead(@CurrentUser() user: AuthUser, @Param('id') id: string) {
    return this.notificationsService.markRead(user.userId, id);
  }

  // Simpan token langganan Web Push browser milik user
  @Post('push-subscription')
  @ApiOperation({ summary: 'Save browser Web Push subscription for user' })
  savePushSubscription(
    @CurrentUser() user: AuthUser,
    @Body() dto: SavePushSubscriptionDto,
  ) {
    return this.notificationsService.savePushSubscription(user.userId, dto);
  }

  // Hapus langganan Web Push browser user dari DB
  @Delete('push-subscription')
  @ApiOperation({ summary: 'Remove browser Web Push subscription for user' })
  deletePushSubscription(@CurrentUser() user: AuthUser) {
    return this.notificationsService.deletePushSubscription(user.userId);
  }
}
