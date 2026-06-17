import { BadRequestException, ForbiddenException, Injectable, NotFoundException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { UserRole } from '../../common/enums/user-role.enum';
import { UsersService } from '../users/users.service';
import { CreateProviderProfileDto } from './dto/create-provider-profile.dto';
import { UpdateProviderProfileDto } from './dto/update-provider-profile.dto';
import { ProviderProfile } from './entities/provider-profile.entity';

@Injectable()
export class ProvidersService {
  constructor(
    @InjectRepository(ProviderProfile)
    private readonly providersRepository: Repository<ProviderProfile>,
    private readonly usersService: UsersService,
  ) {}

  async createMyProfile(userId: string, dto: CreateProviderProfileDto) {
    const user = await this.usersService.findByIdOrFail(userId);

    if (user.role !== UserRole.PROVIDER) {
      throw new ForbiddenException('Only providers can create provider profile');
    }

    const existingProfile = await this.providersRepository.findOne({
      where: { userId },
    });

    if (existingProfile) {
      throw new BadRequestException('Provider profile already exists');
    }

    const profile = this.providersRepository.create({ ...dto, userId });
    return this.providersRepository.save(profile);
  }

  async findMyProfile(userId: string) {
    const profile = await this.providersRepository.findOne({ where: { userId } });

    if (!profile) {
      throw new NotFoundException('Provider profile not found');
    }

    return profile;
  }

  async updateMyProfile(userId: string, dto: UpdateProviderProfileDto) {
    const profile = await this.findMyProfile(userId);
    Object.assign(profile, dto);
    return this.providersRepository.save(profile);
  }

  findAll() {
    return this.providersRepository.find({
      where: { isVerified: true },
      relations: { services: true },
      order: { createdAt: 'DESC' },
    });
  }

  async findByIdOrFail(id: string) {
    const provider = await this.providersRepository.findOne({
      where: { id },
      relations: { user: true, services: true, workingHours: true },
    });

    if (!provider) {
      throw new NotFoundException('Provider not found');
    }

    return provider;
  }

  async verifyProvider(id: string) {
    const provider = await this.findByIdOrFail(id);
    provider.isVerified = true;
    return this.providersRepository.save(provider);
  }
}
