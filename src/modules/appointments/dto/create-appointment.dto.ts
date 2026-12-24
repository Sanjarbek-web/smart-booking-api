import { ApiProperty, ApiPropertyOptional } from "@nestjs/swagger";
import {
  Matches,
  IsDateString,
  IsOptional,
  IsString,
  IsUUID,
} from "class-validator";

export class CreateAppointmentDto {
  @ApiProperty({ example: "uuid-provider-id" })
  @IsUUID()
  providerId: string;

  @ApiProperty({ example: "uuid-service-id" })
  @IsUUID()
  serviceId: string;

  @ApiProperty({ example: "2026-06-10T10:00:00.000Z" })
  @Matches(/T.*(?:Z|[+-]\d{2}:\d{2})$/)
  @IsDateString({ strict: true })
  startAt: string;

  @ApiPropertyOptional({ example: "Please prepare classic haircut style" })
  @IsOptional()
  @IsString()
  notes?: string;
}
