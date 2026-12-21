import { Injectable, OnModuleDestroy, OnModuleInit } from '@nestjs/common';
import { PrismaClient } from '@prisma/client';

// Service koneksi database PostgreSQL lewat Prisma ORM
@Injectable()
export class PrismaService
  extends PrismaClient
  implements OnModuleInit, OnModuleDestroy
{
  // Buka koneksi database saat modul NestJS mulai jalan
  async onModuleInit() {
    await this.$connect();
  }

  // Tutup koneksi database dengan rapi saat aplikasi berhenti
  async onModuleDestroy() {
    await this.$disconnect();
  }
}
