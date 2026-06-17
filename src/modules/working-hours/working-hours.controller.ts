import { Body, Controller, Get, Param, Post, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { CurrentUser } from '../../common/decorators/current-user.decorator';
import { Roles } from '../../common/decorators/roles.decorator';
import { UserRole } from '../../common/enums/user-role.enum';
import { JwtAuthGuard } from '../../common/guards/jwt-auth.guard';
import { RolesGuard } from '../../common/guards/roles.guard';
import { JwtPayload } from '../../common/interfaces/jwt-payload.interface';
import { UpsertWorkingHourDto } from './dto/upsert-working-hour.dto';
import { WorkingHoursService } from './working-hours.service';

@ApiTags('Working Hours')
@Controller('working-hours')
export class WorkingHoursController {
  constructor(private readonly workingHoursService: WorkingHoursService) {}

  @Get('provider/:providerId')
  findByProvider(@Param('providerId') providerId: string) {
    return this.workingHoursService.findByProviderId(providerId);
  }

  @ApiBearerAuth()
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(UserRole.PROVIDER)
  @Post('me')
  upsertMyWorkingHour(
    @CurrentUser() user: JwtPayload,
    @Body() dto: UpsertWorkingHourDto,
  ) {
    return this.workingHoursService.upsertMyWorkingHour(user.sub, dto);
  }
}
