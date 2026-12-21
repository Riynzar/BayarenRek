import { Controller, Get } from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';

// Controller endpoint cek status kesehatan server API
@ApiTags('Health')
@Controller('health')
export class HealthController {
  // Endpoint GET /health buat cek apakah API aktif
  @Get()
  @ApiOperation({ summary: 'Check API health status' })
  check() {
    return {
      status: 'ok',
      app: 'BayarenRek!',
      timestamp: new Date().toISOString(),
    };
  }
}
