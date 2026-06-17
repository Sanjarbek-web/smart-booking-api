import { BadRequestException, ForbiddenException, Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { AppointmentStatus } from '../../common/enums/appointment-status.enum';
import { AppointmentsService } from '../appointments/appointments.service';
import { CreateReviewDto } from './dto/create-review.dto';
import { Review } from './entities/review.entity';

@Injectable()
export class ReviewsService {
  constructor(
    @InjectRepository(Review)
    private readonly reviewsRepository: Repository<Review>,
    private readonly appointmentsService: AppointmentsService,
  ) {}

  async create(clientId: string, dto: CreateReviewDto) {
    const appointment = await this.appointmentsService.findByIdOrFail(dto.appointmentId);

    if (appointment.clientId !== clientId) {
      throw new ForbiddenException('You can review only your own appointment');
    }

    if (appointment.status !== AppointmentStatus.COMPLETED) {
      throw new BadRequestException('Only completed appointments can be reviewed');
    }

    const existingReview = await this.reviewsRepository.findOne({
      where: { appointmentId: appointment.id },
    });

    if (existingReview) {
      throw new BadRequestException('Appointment already reviewed');
    }

    const review = this.reviewsRepository.create({
      clientId,
      providerId: appointment.providerId,
      appointmentId: appointment.id,
      rating: dto.rating,
      comment: dto.comment,
    });

    return this.reviewsRepository.save(review);
  }

  findByProvider(providerId: string) {
    return this.reviewsRepository.find({
      where: { providerId },
      relations: { client: true },
      order: { createdAt: 'DESC' },
    });
  }
}
