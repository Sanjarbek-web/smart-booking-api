import { Controller, Get } from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';

@ApiTags('Health')
@Controller('health')
export class AppController {
  @Get()
  health() {
    return {
      status: 'ok',
      service: 'smart-booking-api',
      timestamp: new Date().toISOString(),
    };
  }
}
