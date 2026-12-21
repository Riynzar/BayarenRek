import { Module } from '@nestjs/common';
import { EventsModule } from '../events/events.module';
import { ExpensesController } from './expenses.controller';
import { ExpensesService } from './expenses.service';
import { ReceiptScannerService } from './receipt-scanner.service';

@Module({
  imports: [EventsModule],
  controllers: [ExpensesController],
  providers: [ExpensesService, ReceiptScannerService],
  exports: [ExpensesService, ReceiptScannerService],
})
export class ExpensesModule {}
