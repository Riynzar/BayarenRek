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
import { GroupMemberGuard } from '../common/guards/group-member.guard';
import { CreateEventDto } from './dto/create-event.dto';
import { ListEventsQueryDto } from './dto/list-events-query.dto';
import { UpdateEventDto } from './dto/update-event.dto';
import { EventBalanceService } from './event-balance.service';
import { EventsService } from './events.service';

@ApiTags('Events')
@ApiCookieAuth('access_token')
@UseGuards(JwtAuthGuard)
@Controller()
export class EventsController {
  constructor(
    private readonly eventsService: EventsService,
    private readonly eventBalanceService: EventBalanceService,
  ) {}

  // Ambil daftar event dalam grup dengan filter dan paginasi
  @Get('groups/:groupId/events')
  @UseGuards(GroupMemberGuard)
  @ApiOperation({ summary: 'List events inside a group with search, status, and date filters' })
  listGroupEvents(
    @Param('groupId') groupId: string,
    @Query() query: ListEventsQueryDto,
  ) {
    return this.eventsService.listGroupEvents(groupId, query);
  }

  // Buat event patungan baru di dalam grup
  @Post('groups/:groupId/events')
  @UseGuards(GroupMemberGuard)
  @ApiOperation({ summary: 'Create a new event inside a group' })
  createEvent(
    @Param('groupId') groupId: string,
    @CurrentUser() user: AuthUser,
    @Body() dto: CreateEventDto,
  ) {
    return this.eventsService.createEvent(groupId, user.userId, dto);
  }

  // Ambil detail event beserta ringkasan anggota grup
  @Get('events/:eventId')
  @UseGuards(GroupMemberGuard)
  @ApiOperation({ summary: 'Get event details and group members' })
  getEvent(
    @Param('eventId') eventId: string,
    @CurrentUser() user: AuthUser,
  ) {
    return this.eventsService.getEvent(eventId, user.userId);
  }

  // Perbarui data event oleh pembuat atau admin grup
  @Patch('events/:eventId')
  @UseGuards(GroupMemberGuard)
  @ApiOperation({ summary: 'Update an event (creator or group ADMIN)' })
  updateEvent(
    @Param('eventId') eventId: string,
    @CurrentUser() user: AuthUser,
    @Body() dto: UpdateEventDto,
  ) {
    return this.eventsService.updateEvent(eventId, user.userId, dto);
  }

  // Hapus event oleh pembuat atau admin jika sudah lunas
  @Delete('events/:eventId')
  @UseGuards(GroupMemberGuard)
  @ApiOperation({ summary: 'Delete an event (creator or group ADMIN)' })
  deleteEvent(
    @Param('eventId') eventId: string,
    @CurrentUser() user: AuthUser,
  ) {
    return this.eventsService.deleteEvent(eventId, user.userId);
  }

  // Ambil saldo bersih anggota, rencana transfer minimal, dan pelunasan
  @Get('events/:eventId/balances')
  @UseGuards(GroupMemberGuard)
  @ApiOperation({
    summary: 'Get per-member net balances, minimal transfer plan, and settlements',
  })
  getBalances(@Param('eventId') eventId: string) {
    return this.eventBalanceService.getEventBalances(eventId);
  }
}
