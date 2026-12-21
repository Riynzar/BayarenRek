import {
  Controller,
  ForbiddenException,
  Get,
  NotFoundException,
  Param,
  Res,
  UseGuards,
} from '@nestjs/common';
import { ApiCookieAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { Response } from 'express';
import * as fs from 'fs';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import {
  AuthUser,
  CurrentUser,
} from '../common/decorators/current-user.decorator';
import {
  getContentTypeFromPath,
  resolveSafeUploadPath,
} from '../common/uploads/file-validation.util';
import { PrismaService } from '../prisma/prisma.service';

@ApiTags('Files')
@ApiCookieAuth('access_token')
@UseGuards(JwtAuthGuard)
@Controller('files')
export class FilesController {
  constructor(private readonly prisma: PrismaService) {}

  // Validasi path lokal lalu stream file gambar ke response
  protected streamRelativeFile(relativePath: string, res: Response): void {
    const fullPath = resolveSafeUploadPath(relativePath);
    if (!fullPath || !fs.existsSync(fullPath)) {
      throw new NotFoundException('File tidak ditemukan.');
    }
    res.setHeader('Content-Type', getContentTypeFromPath(relativePath));
    res.setHeader('Cache-Control', 'private, max-age=300');
    fs.createReadStream(fullPath).pipe(res);
  }

  // Stream foto avatar pengguna untuk request terautentikasi
  @Get('avatars/:id')
  @ApiOperation({ summary: 'Stream a user avatar image (JWT required)' })
  async getAvatar(@Param('id') userId: string, @Res() res: Response) {
    const user = await this.prisma.user.findUnique({
      where: { id: userId },
      select: { avatarPath: true },
    });
    if (!user?.avatarPath) {
      throw new NotFoundException('Avatar tidak ditemukan.');
    }
    this.streamRelativeFile(user.avatarPath, res);
  }

  // Stream gambar struk khusus anggota grup
  @Get('receipts/:expenseId')
  @ApiOperation({
    summary: 'Stream an expense receipt image (JWT + group membership required)',
  })
  async getReceipt(
    @Param('expenseId') expenseId: string,
    @CurrentUser() user: AuthUser,
    @Res() res: Response,
  ) {
    const expense = await this.prisma.expense.findUnique({
      where: { id: expenseId },
      select: {
        receiptPath: true,
        event: { select: { groupId: true } },
      },
    });
    if (!expense || !expense.receiptPath) {
      throw new NotFoundException('Struk tidak ditemukan.');
    }

    const membership = await this.prisma.groupMember.findUnique({
      where: {
        groupId_userId: { groupId: expense.event.groupId, userId: user.userId },
      },
    });
    if (!membership) {
      throw new ForbiddenException('Kamu tidak memiliki akses ke struk ini.');
    }

    this.streamRelativeFile(expense.receiptPath, res);
  }

  // Stream bukti transfer pelunasan khusus anggota grup
  @Get('proofs/:settlementId')
  @ApiOperation({
    summary:
      'Stream a settlement payment proof image (JWT + group membership required)',
  })
  async getProof(
    @Param('settlementId') settlementId: string,
    @CurrentUser() user: AuthUser,
    @Res() res: Response,
  ) {
    const settlement = await this.prisma.settlement.findUnique({
      where: { id: settlementId },
      select: {
        proofPath: true,
        event: { select: { groupId: true } },
      },
    });
    if (!settlement || !settlement.proofPath) {
      throw new NotFoundException('Bukti pembayaran tidak ditemukan.');
    }

    const membership = await this.prisma.groupMember.findUnique({
      where: {
        groupId_userId: {
          groupId: settlement.event.groupId,
          userId: user.userId,
        },
      },
    });
    if (!membership) {
      throw new ForbiddenException(
        'Kamu tidak memiliki akses ke bukti pembayaran ini.',
      );
    }

    this.streamRelativeFile(settlement.proofPath, res);
  }
}
