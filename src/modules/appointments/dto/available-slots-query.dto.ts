import { ApiProperty } from "@nestjs/swagger";
import { IsDateString, IsUUID, Matches } from "class-validator";

export class AvailableSlotsQueryDto {
  @ApiProperty({ example: "2026-06-10" })
  @Matches(/^\d{4}-\d{2}-\d{2}$/)
  @IsDateString({ strict: true })
  date: string;

  @ApiProperty({ example: "uuid-service-id" })
  @IsUUID()
  serviceId: string;
}
