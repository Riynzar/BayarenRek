import { NestFactory } from '@nestjs/core';
import { ConfigService } from '@nestjs/config';
import { DocumentBuilder, SwaggerModule } from '@nestjs/swagger';
import { AppModule } from './app.module';
import { configureApp } from './app.setup';

// Entry point utama buat nyalain server NestJS & Swagger
async function bootstrap() {
  const app = await NestFactory.create(AppModule);
  configureApp(app);

  const configService = app.get(ConfigService);
  const swaggerEnabled = configService.get<string>('SWAGGER_ENABLED') === 'true';

  // Setup dokumentasi Swagger API kalau fitur docs diaktifkan
  if (swaggerEnabled) {
    const swaggerConfig = new DocumentBuilder()
      .setTitle('BayarenRek! API')
      .setDescription('Tak Talangi Sek, Tapi Bayaren Rek! | Split Bill & Group Expense Manager API')
      .setVersion('1.0')
      .addCookieAuth('access_token')
      .build();
    const document = SwaggerModule.createDocument(app, swaggerConfig);
    SwaggerModule.setup('docs', app, document);
  }

  // Jalankan server API di port dari env (default 4000)
  const port = Number(configService.get<string>('PORT') || 4000);
  await app.listen(port);
  console.log(`BayarenRek! API ready on http://localhost:${port}`);
}

bootstrap();
