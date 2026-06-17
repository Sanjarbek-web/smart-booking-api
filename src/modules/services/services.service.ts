import { ForbiddenException, Injectable, NotFoundException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { CategoriesService } from '../categories/categories.service';
import { ProvidersService } from '../providers/providers.service';
import { CreateServiceDto } from './dto/create-service.dto';
import { UpdateServiceDto } from './dto/update-service.dto';
import { OfferedService } from './entities/offered-service.entity';

@Injectable()
export class ServicesService {
  constructor(
    @InjectRepository(OfferedService)
    private readonly servicesRepository: Repository<OfferedService>,
    private readonly providersService: ProvidersService,
    private readonly categoriesService: CategoriesService,
  ) {}

  async create(userId: string, dto: CreateServiceDto) {
    const provider = await this.providersService.findMyProfile(userId);

    if (dto.categoryId) {
      await this.categoriesService.findByIdOrFail(dto.categoryId);
    }

    const service = this.servicesRepository.create({
      ...dto,
      price: dto.price.toString(),
      providerId: provider.id,
    });

    return this.servicesRepository.save(service);
  }

  findAll(providerId?: string, categoryId?: string) {
    return this.servicesRepository.find({
      where: {
        ...(providerId ? { providerId } : {}),
        ...(categoryId ? { categoryId } : {}),
        isActive: true,
      },
      relations: { provider: true, category: true },
      order: { createdAt: 'DESC' },
    });
  }

  async findByIdOrFail(id: string) {
    const service = await this.servicesRepository.findOne({
      where: { id },
      relations: { provider: true, category: true },
    });

    if (!service) {
      throw new NotFoundException('Service not found');
    }

    return service;
  }

  async update(userId: string, id: string, dto: UpdateServiceDto) {
    const provider = await this.providersService.findMyProfile(userId);
    const service = await this.findByIdOrFail(id);

    if (service.providerId !== provider.id) {
      throw new ForbiddenException('You can update only your own services');
    }

    if (dto.categoryId) {
      await this.categoriesService.findByIdOrFail(dto.categoryId);
    }

    Object.assign(service, {
      ...dto,
      ...(dto.price !== undefined ? { price: dto.price.toString() } : {}),
    });

    return this.servicesRepository.save(service);
  }

  async remove(userId: string, id: string) {
    const provider = await this.providersService.findMyProfile(userId);
    const service = await this.findByIdOrFail(id);

    if (service.providerId !== provider.id) {
      throw new ForbiddenException('You can delete only your own services');
    }

    service.isActive = false;
    await this.servicesRepository.save(service);

    return { message: 'Service deactivated successfully' };
  }
}
