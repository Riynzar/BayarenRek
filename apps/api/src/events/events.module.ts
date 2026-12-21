import { Module } from '@nestjs/common';
import { EventBalanceService } from './event-balance.service';
import { EventsController } from './events.controller';
import { EventsService } from './events.service';

@Module({
  controllers: [EventsController],
  providers: [EventsService, EventBalanceService],
  exports: [EventsService, EventBalanceService],
})
export class EventsModule {}
