import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { Weekday } from '../../common/enums/weekday.enum';
import { ProvidersService } from '../providers/providers.service';
import { UpsertWorkingHourDto } from './dto/upsert-working-hour.dto';
import { WorkingHour } from './entities/working-hour.entity';

@Injectable()
export class WorkingHoursService {
  constructor(
    @InjectRepository(WorkingHour)
    private readonly workingHoursRepository: Repository<WorkingHour>,
    private readonly providersService: ProvidersService,
  ) {}

  async upsertMyWorkingHour(userId: string, dto: UpsertWorkingHourDto) {
    if (dto.startTime >= dto.endTime) {
      throw new BadRequestException('startTime must be before endTime');
    }

    const provider = await this.providersService.findMyProfile(userId);
    let workingHour = await this.workingHoursRepository.findOne({
      where: { providerId: provider.id, dayOfWeek: dto.dayOfWeek },
    });

    if (!workingHour) {
      workingHour = this.workingHoursRepository.create({
        providerId: provider.id,
        dayOfWeek: dto.dayOfWeek,
      });
    }

    workingHour.startTime = dto.startTime;
    workingHour.endTime = dto.endTime;
    workingHour.isActive = dto.isActive ?? true;

    return this.workingHoursRepository.save(workingHour);
  }

  findByProviderId(providerId: string) {
    return this.workingHoursRepository.find({
      where: { providerId },
      order: { dayOfWeek: 'ASC' },
    });
  }

  async findByProviderAndDay(providerId: string, dayOfWeek: Weekday) {
    const workingHour = await this.workingHoursRepository.findOne({
      where: { providerId, dayOfWeek, isActive: true },
    });

    if (!workingHour) {
      throw new NotFoundException('Provider is not working on this day');
    }

    return workingHour;
  }
}
