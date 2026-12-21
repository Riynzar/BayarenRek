import { Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { APP_GUARD } from '@nestjs/core';
import { ScheduleModule } from '@nestjs/schedule';
import { ThrottlerGuard, ThrottlerModule } from '@nestjs/throttler';
import { AdminModule } from './admin/admin.module';
import { AuthModule } from './auth/auth.module';
import { OriginGuard } from './common/guards/origin.guard';
import { DebtsModule } from './debts/debts.module';
import { EventsModule } from './events/events.module';
import { ExpensesModule } from './expenses/expenses.module';
import { FilesModule } from './files/files.module';
import { FriendsModule } from './friends/friends.module';
import { GroupsModule } from './groups/groups.module';
import { HealthController } from './health/health.controller';
import { NotificationsModule } from './notifications/notifications.module';
import { PrismaModule } from './prisma/prisma.module';
import { SettlementsModule } from './settlements/settlements.module';
import { UsersModule } from './users/users.module';

// Modul root yang gabungin semua fitur, cron, throttler, & guard global
@Module({
  imports: [
    // Load variabel environment (.env) secara global
    ConfigModule.forRoot({
      isGlobal: true,
      envFilePath: ['.env', '../../.env'],
    }),
    // Aktifkan scheduler buat cron job pengingat utang otomatis
    ScheduleModule.forRoot(),
    // Konfigurasi rate limiting anti-spam (120 request/menit)
    ThrottlerModule.forRoot([
      {
        ttl: 60_000,
        limit: Number(process.env.THROTTLE_LIMIT || 120),
        // Avoid flaky 429s across sequential E2E suites while keeping throttling live in dev/prod.
        skipIf: () => process.env.NODE_ENV === 'test',
      },
    ]),
    PrismaModule,
    NotificationsModule,
    AuthModule,
    UsersModule,
    FilesModule,
    FriendsModule,
    GroupsModule,
    EventsModule,
    ExpensesModule,
    SettlementsModule,
    DebtsModule,
    AdminModule,
  ],
  controllers: [HealthController],
  providers: [
    // Guard global cek Origin anti-CSRF
    {
      provide: APP_GUARD,
      useClass: OriginGuard,
    },
    // Guard global pembatas frekuensi request (rate limiter)
    {
      provide: APP_GUARD,
      useClass: ThrottlerGuard,
    },
  ],
})
export class AppModule {}
