import { Global, Module } from '@nestjs/common';
import { MailService } from './mail.service';
import { NotificationsController } from './notifications.controller';
import { NotificationsService } from './notifications.service';
import { ReminderCronService } from './reminder-cron.service';
import { WebPushService } from './web-push.service';

@Global()
@Module({
  controllers: [NotificationsController],
  providers: [
    MailService,
    WebPushService,
    NotificationsService,
    ReminderCronService,
  ],
  exports: [
    MailService,
    WebPushService,
    NotificationsService,
    ReminderCronService,
  ],
})
export class NotificationsModule {}
