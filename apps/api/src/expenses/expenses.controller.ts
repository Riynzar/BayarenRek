import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  Patch,
  Post,
  Query,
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
import { CreateExpenseDto } from './dto/create-expense.dto';
import { ListExpensesQueryDto } from './dto/list-expenses-query.dto';
import { UpdateExpenseDto } from './dto/update-expense.dto';
import { ExpensesService } from './expenses.service';
import { ReceiptScannerService } from './receipt-scanner.service';

@ApiTags('Expenses')
@ApiCookieAuth('access_token')
@UseGuards(JwtAuthGuard)
@Controller()
export class ExpensesController {
  constructor(
    private readonly expensesService: ExpensesService,
    private readonly receiptScannerService: ReceiptScannerService,
  ) {}

  // Ambil daftar pengeluaran event dengan filter dan paginasi
  @Get('events/:eventId/expenses')
  @UseGuards(GroupMemberGuard)
  @ApiOperation({
    summary: 'List expenses in an event with search, category, payer filters & pagination',
  })
  listEventExpenses(
    @Param('eventId') eventId: string,
    @Query() query: ListExpensesQueryDto,
  ) {
    return this.expensesService.listEventExpenses(eventId, query);
  }

  // Catat pengeluaran baru (bagi rata atau per item) dengan struk
  @Post('events/:eventId/expenses')
  @UseGuards(GroupMemberGuard)
  @UseInterceptors(
    FileInterceptor('receipt', createImageUploadOptions('receipts')),
  )
  @ApiConsumes('multipart/form-data', 'application/json')
  @ApiOperation({
    summary: 'Create an EQUAL or ITEMIZED expense with optional receipt upload',
  })
  createExpense(
    @Param('eventId') eventId: string,
    @CurrentUser() user: AuthUser,
    @Body() dto: CreateExpenseDto,
    @UploadedFile() receipt?: Express.Multer.File,
  ) {
    return this.expensesService.createExpense(eventId, user.userId, dto, receipt);
  }

  // Pindai foto struk otomatis lewat layanan OCR
  @Post('expenses/scan-receipt')
  @UseInterceptors(
    FileInterceptor('receipt', createImageUploadOptions('receipts')),
  )
  @ApiConsumes('multipart/form-data')
  @ApiOperation({
    summary: 'Auto-scan a receipt image via OCR service for editable review form',
  })
  scanReceipt(@UploadedFile() receipt?: Express.Multer.File) {
    return this.receiptScannerService.scanReceiptFile(receipt);
  }

  // Ambil detail lengkap satu pengeluaran
  @Get('expenses/:id')
  @ApiOperation({ summary: 'Get expense detail' })
  getExpense(@Param('id') id: string, @CurrentUser() user: AuthUser) {
    return this.expensesService.getExpense(id, user.userId);
  }

  // Perbarui pengeluaran jika event belum terkunci pelunasan
  @Patch('expenses/:id')
  @UseInterceptors(
    FileInterceptor('receipt', createImageUploadOptions('receipts')),
  )
  @ApiConsumes('multipart/form-data', 'application/json')
  @ApiOperation({
    summary: 'Update expense (creator/ADMIN only, locked if pending or confirmed settlement exists)',
  })
  updateExpense(
    @Param('id') id: string,
    @CurrentUser() user: AuthUser,
    @Body() dto: UpdateExpenseDto,
    @UploadedFile() receipt?: Express.Multer.File,
  ) {
    return this.expensesService.updateExpense(id, user.userId, dto, receipt);
  }

  // Hapus pengeluaran jika event belum terkunci pelunasan
  @Delete('expenses/:id')
  @ApiOperation({
    summary: 'Delete expense (creator/ADMIN only, locked if pending or confirmed settlement exists)',
  })
  deleteExpense(@Param('id') id: string, @CurrentUser() user: AuthUser) {
    return this.expensesService.deleteExpense(id, user.userId);
  }
}
