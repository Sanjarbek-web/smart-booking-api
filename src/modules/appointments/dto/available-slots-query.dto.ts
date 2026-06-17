import { ApiProperty } from '@nestjs/swagger';
import { IsDateString, IsUUID } from 'class-validator';

export class AvailableSlotsQueryDto {
  @ApiProperty({ example: '2026-06-10' })
  @IsDateString()
  date: string;

  @ApiProperty({ example: 'uuid-service-id' })
  @IsUUID()
  serviceId: string;
}
