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
import { CreateFriendRequestDto } from './dto/create-friend-request.dto';
import { ListFriendsQueryDto } from './dto/list-friends-query.dto';
import { FriendsService } from './friends.service';

@ApiTags('Friends')
@ApiCookieAuth('access_token')
@UseGuards(JwtAuthGuard)
@Controller('friends')
export class FriendsController {
  constructor(private readonly friendsService: FriendsService) {}

  @Get()
  @ApiOperation({ summary: 'List accepted friends or pending requests' })
  list(@CurrentUser() user: AuthUser, @Query() query: ListFriendsQueryDto) {
    return this.friendsService.listFriends(user.userId, query);
  }

  @Post('requests')
  @ApiOperation({ summary: 'Send a friend request (auto-accepts mutual pending)' })
  sendRequest(
    @CurrentUser() user: AuthUser,
    @Body() dto: CreateFriendRequestDto,
  ) {
    return this.friendsService.sendRequest(user.userId, dto);
  }

  @Patch('requests/:id/accept')
  @ApiOperation({ summary: 'Accept an incoming friend request' })
  accept(@CurrentUser() user: AuthUser, @Param('id') id: string) {
    return this.friendsService.acceptRequest(user.userId, id);
  }

  @Patch('requests/:id/reject')
  @ApiOperation({ summary: 'Reject an incoming friend request' })
  reject(@CurrentUser() user: AuthUser, @Param('id') id: string) {
    return this.friendsService.rejectRequest(user.userId, id);
  }

  @Delete(':id')
  @ApiOperation({ summary: 'Remove an accepted friend or cancel a pending request' })
  remove(@CurrentUser() user: AuthUser, @Param('id') id: string) {
    return this.friendsService.removeFriend(user.userId, id);
  }
}
