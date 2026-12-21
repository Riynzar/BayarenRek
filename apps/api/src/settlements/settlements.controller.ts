import {
  Body,
  Controller,
  Param,
  Patch,
  Post,
  UploadedFile,
  UseGuards,
  UseInterceptors,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import {
  ApiConsumes,
  ApiCookieAuth,
  ApiOperation,
  ApiTags,
} from '@nestjs/swagger';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import {
  AuthUser,
  CurrentUser,
} from '../common/decorators/current-user.decorator';
import { GroupMemberGuard } from '../common/guards/group-member.guard';
import { createImageUploadOptions } from '../common/uploads/file-validation.util';
import { CreateOffsetSettlementDto } from './dto/create-offset-settlement.dto';
import { CreateTransferSettlementDto } from './dto/create-transfer-settlement.dto';
import { SettlementsService } from './settlements.service';

@ApiTags('Settlements')
@ApiCookieAuth('access_token')
@UseGuards(JwtAuthGuard)
@Controller()
export class SettlementsController {
  constructor(private readonly settlementsService: SettlementsService) {}

  // Ajukan pelunasan transfer dengan opsi unggah bukti bayar
  @Post('events/:eventId/settlements')
  @UseGuards(GroupMemberGuard)
  @UseInterceptors(FileInterceptor('proof', createImageUploadOptions('proofs')))
  @ApiConsumes('multipart/form-data', 'application/json')
  @ApiOperation({
    summary: 'Submit a TRANSFER settlement with optional payment proof image',
  })
  createTransfer(
    @Param('eventId') eventId: string,
    @CurrentUser() user: AuthUser,
    @Body() dto: CreateTransferSettlementDto,
    @UploadedFile() proof?: Express.Multer.File,
  ) {
    return this.settlementsService.createTransfer(
      eventId,
      user.userId,
      dto,
      proof,
    );
  }

  // Ajukan pelunasan offset lintas event secara atomik
  @Post('settlements/offset')
  @ApiOperation({
    summary:
      'Propose a cross-event OFFSET settlement ("Bayar dengan Sisa Utang") creating 2 paired records atomically',
  })
  createOffset(
    @CurrentUser() user: AuthUser,
    @Body() dto: CreateOffsetSettlementDto,
  ) {
    return this.settlementsService.createOffset(user.userId, dto);
  }

  // Konfirmasi pengajuan pelunasan yang masih tertunda
  @Patch('settlements/:id/confirm')
  @ApiOperation({
    summary: 'Confirm a pending settlement (receiver for TRANSFER; counterparty for OFFSET)',
  })
  confirm(@Param('id') id: string, @CurrentUser() user: AuthUser) {
    return this.settlementsService.confirmSettlement(id, user.userId);
  }

  // Tolak pengajuan pelunasan yang masih tertunda
  @Patch('settlements/:id/reject')
  @ApiOperation({
    summary: 'Reject a pending settlement (receiver for TRANSFER; counterparty for OFFSET)',
  })
  reject(@Param('id') id: string, @CurrentUser() user: AuthUser) {
    return this.settlementsService.rejectSettlement(id, user.userId);
  }

  // Batalkan pengajuan pelunasan milik sendiri yang belum diproses
  @Patch('settlements/:id/cancel')
  @ApiOperation({
    summary: 'Cancel own pending settlement submission',
  })
  cancel(@Param('id') id: string, @CurrentUser() user: AuthUser) {
    return this.settlementsService.cancelSettlement(id, user.userId);
  }
}
