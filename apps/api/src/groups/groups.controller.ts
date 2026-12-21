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
import { GroupAdminGuard } from '../common/guards/group-admin.guard';
import { GroupMemberGuard } from '../common/guards/group-member.guard';
import { AddGroupMemberDto } from './dto/add-group-member.dto';
import { CreateGroupDto } from './dto/create-group.dto';
import { ListGroupsQueryDto } from './dto/list-groups-query.dto';
import { UpdateGroupDto } from './dto/update-group.dto';
import { GroupsService } from './groups.service';

@ApiTags('Groups')
@ApiCookieAuth('access_token')
@UseGuards(JwtAuthGuard)
@Controller('groups')
export class GroupsController {
  constructor(private readonly groupsService: GroupsService) {}

  // Ambil daftar grup yang diikuti pengguna
  @Get()
  @ApiOperation({ summary: 'List groups the authenticated user belongs to' })
  list(@CurrentUser() user: AuthUser, @Query() query: ListGroupsQueryDto) {
    return this.groupsService.listGroups(user.userId, query);
  }

  // Buat grup baru dengan pembuat sebagai admin
  @Post()
  @ApiOperation({ summary: 'Create a new group (creator becomes ADMIN)' })
  create(@CurrentUser() user: AuthUser, @Body() dto: CreateGroupDto) {
    return this.groupsService.createGroup(user.userId, dto);
  }

  // Ambil daftar undangan grup masuk yang tertunda
  @Get('invitations')
  @ApiOperation({
    summary: 'List incoming pending group invitations for the current user',
  })
  listIncomingInvitations(@CurrentUser() user: AuthUser) {
    return this.groupsService.listIncomingInvitations(user.userId);
  }

  // Terima undangan masuk grup yang tertunda
  @Patch('invitations/:invitationId/accept')
  @ApiOperation({ summary: 'Accept a pending group invitation and join the group' })
  acceptInvitation(
    @Param('invitationId') invitationId: string,
    @CurrentUser() user: AuthUser,
  ) {
    return this.groupsService.acceptInvitation(invitationId, user.userId);
  }

  // Tolak undangan masuk grup yang tertunda
  @Patch('invitations/:invitationId/reject')
  @ApiOperation({ summary: 'Reject a pending group invitation' })
  rejectInvitation(
    @Param('invitationId') invitationId: string,
    @CurrentUser() user: AuthUser,
  ) {
    return this.groupsService.rejectInvitation(invitationId, user.userId);
  }

  // Ambil detail grup beserta daftar anggota
  @Get(':groupId')
  @UseGuards(GroupMemberGuard)
  @ApiOperation({ summary: 'Get group details and members' })
  getOne(@Param('groupId') groupId: string, @CurrentUser() user: AuthUser) {
    return this.groupsService.getGroup(groupId, user.userId);
  }

  // Ubah nama atau deskripsi grup khusus admin
  @Patch(':groupId')
  @UseGuards(GroupAdminGuard)
  @ApiOperation({ summary: 'Update group metadata (ADMIN only)' })
  update(@Param('groupId') groupId: string, @Body() dto: UpdateGroupDto) {
    return this.groupsService.updateGroup(groupId, dto);
  }

  // Hapus grup khusus admin jika semua saldo lunas
  @Delete(':groupId')
  @UseGuards(GroupAdminGuard)
  @ApiOperation({ summary: 'Delete a group and its events (ADMIN only)' })
  delete(@Param('groupId') groupId: string) {
    return this.groupsService.deleteGroup(groupId);
  }

  // Tambah teman langsung atau kirim undangan ke non-teman
  @Post(':groupId/members')
  @UseGuards(GroupAdminGuard)
  @ApiOperation({
    summary:
      'Add an accepted friend directly, or send a verification invite to a non-friend by username/email (ADMIN only)',
  })
  addMember(
    @Param('groupId') groupId: string,
    @CurrentUser() user: AuthUser,
    @Body() dto: AddGroupMemberDto,
  ) {
    return this.groupsService.addMember(groupId, user.userId, dto);
  }

  // Batalkan undangan grup keluar yang masih tertunda
  @Delete(':groupId/invitations/:invitationId')
  @UseGuards(GroupAdminGuard)
  @ApiOperation({ summary: 'Cancel a pending outgoing group invitation (ADMIN only)' })
  cancelInvitation(
    @Param('groupId') groupId: string,
    @Param('invitationId') invitationId: string,
  ) {
    return this.groupsService.cancelInvitation(groupId, invitationId);
  }

  // Promosikan anggota grup menjadi admin
  @Patch(':groupId/members/:userId/promote')
  @UseGuards(GroupAdminGuard)
  @ApiOperation({ summary: 'Promote an existing member to group ADMIN (ADMIN only)' })
  promoteMember(
    @Param('groupId') groupId: string,
    @Param('userId') targetUserId: string,
    @CurrentUser() user: AuthUser,
  ) {
    return this.groupsService.promoteMemberToAdmin(
      groupId,
      user.userId,
      targetUserId,
    );
  }

  // Keluarkan anggota atau keluar sendiri jika saldo nol
  @Delete(':groupId/members/:userId')
  @ApiOperation({ summary: 'Remove a member (ADMIN) or leave group (self) if net balance is 0' })
  removeMember(
    @Param('groupId') groupId: string,
    @Param('userId') targetUserId: string,
    @CurrentUser() user: AuthUser,
  ) {
    return this.groupsService.removeMember(groupId, user.userId, targetUserId);
  }
}
