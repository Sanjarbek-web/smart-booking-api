import { ApiPropertyOptional } from '@nestjs/swagger';
import { IsOptional, IsString } from 'class-validator';

export class CancelAppointmentDto {
  @ApiPropertyOptional({ example: 'I cannot come at this time' })
  @IsOptional()
  @IsString()
  reason?: string;
}
