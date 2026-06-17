import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { IsOptional, IsString } from 'class-validator';

export class CreateCategoryDto {
  @ApiProperty({ example: 'Barber' })
  @IsString()
  name: string;

  @ApiPropertyOptional({ example: 'Haircut and grooming services' })
  @IsOptional()
  @IsString()
  description?: string;
}
