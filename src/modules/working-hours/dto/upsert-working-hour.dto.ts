import { ApiProperty } from '@nestjs/swagger';
import { IsBoolean, IsEnum, IsOptional, Matches } from 'class-validator';
import { Weekday } from '../../../common/enums/weekday.enum';

export class UpsertWorkingHourDto {
  @ApiProperty({ enum: Weekday })
  @IsEnum(Weekday)
  dayOfWeek: Weekday;

  @ApiProperty({ example: '09:00' })
  @Matches(/^([01]\d|2[0-3]):([0-5]\d)$/)
  startTime: string;

  @ApiProperty({ example: '18:00' })
  @Matches(/^([01]\d|2[0-3]):([0-5]\d)$/)
  endTime: string;

  @ApiProperty({ example: true })
  @IsOptional()
  @IsBoolean()
  isActive?: boolean;
}
