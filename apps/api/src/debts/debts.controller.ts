import { Controller, Get, UseGuards } from '@nestjs/common';
import { ApiCookieAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import {
  AuthUser,
  CurrentUser,
} from '../common/decorators/current-user.decorator';
import { DebtsService } from './debts.service';

@ApiTags('Debts')
@ApiCookieAuth('access_token')
@UseGuards(JwtAuthGuard)
@Controller('debts')
export class DebtsController {
  constructor(private readonly debtsService: DebtsService) {}

  // Ambil rekap utang-piutang pengguna lintas grup dan event
  @Get()
  @ApiOperation({
    summary:
      'Aggregate caller debts & credits across all groups/events, grouped per person with offset availability',
  })
  getMyDebts(@CurrentUser() user: AuthUser) {
    return this.debtsService.getMyDebts(user.userId);
  }
}
