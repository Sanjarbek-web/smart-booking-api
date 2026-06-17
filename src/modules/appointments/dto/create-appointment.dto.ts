import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { IsDateString, IsOptional, IsString, IsUUID } from 'class-validator';

export class CreateAppointmentDto {
  @ApiProperty({ example: 'uuid-provider-id' })
  @IsUUID()
  providerId: string;

  @ApiProperty({ example: 'uuid-service-id' })
  @IsUUID()
  serviceId: string;

  @ApiProperty({ example: '2026-06-10T10:00:00.000Z' })
  @IsDateString()
  startAt: string;

  @ApiPropertyOptional({ example: 'Please prepare classic haircut style' })
  @IsOptional()
  @IsString()
  notes?: string;
}
