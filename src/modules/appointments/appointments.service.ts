import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from "@nestjs/common";
import { InjectRepository } from "@nestjs/typeorm";
import { EntityManager, Repository } from "typeorm";
import { AppointmentStatus } from "../../common/enums/appointment-status.enum";
import { UserRole } from "../../common/enums/user-role.enum";
import { Weekday } from "../../common/enums/weekday.enum";
import { JwtPayload } from "../../common/interfaces/jwt-payload.interface";
import { ProvidersService } from "../providers/providers.service";
import { ServicesService } from "../services/services.service";
import { WorkingHoursService } from "../working-hours/working-hours.service";
import { generateAvailableSlots } from "./appointments.util";
import { CancelAppointmentDto } from "./dto/cancel-appointment.dto";
import { CreateAppointmentDto } from "./dto/create-appointment.dto";
import { Appointment } from "./entities/appointment.entity";

const WEEKDAYS: Weekday[] = [
  Weekday.SUNDAY,
  Weekday.MONDAY,
  Weekday.TUESDAY,
  Weekday.WEDNESDAY,
  Weekday.THURSDAY,
  Weekday.FRIDAY,
  Weekday.SATURDAY,
];

@Injectable()
export class AppointmentsService {
  constructor(
    @InjectRepository(Appointment)
    private readonly appointmentsRepository: Repository<Appointment>,
    private readonly providersService: ProvidersService,
    private readonly servicesService: ServicesService,
    private readonly workingHoursService: WorkingHoursService,
  ) {}

  async create(clientId: string, dto: CreateAppointmentDto) {
    const provider = await this.providersService.findByIdOrFail(dto.providerId);

    if (!provider.isVerified) {
      throw new BadRequestException("Provider is not verified yet");
    }

    const service = await this.servicesService.findByIdOrFail(dto.serviceId);

    if (!service.isActive || service.providerId !== provider.id) {
      throw new BadRequestException("Service does not belong to this provider");
    }

    const startAt = new Date(dto.startAt);
    if (!Number.isFinite(startAt.getTime()) || startAt <= new Date()) {
      throw new BadRequestException("Appointment must start in the future");
    }
    const endAt = new Date(
      startAt.getTime() + service.durationMinutes * 60 * 1000,
    );

    await this.ensureInsideWorkingHours(provider.id, startAt, endAt);

    return this.appointmentsRepository.manager.transaction(async (manager) => {
      await manager.query("SELECT pg_advisory_xact_lock(hashtext($1))", [
        provider.id,
      ]);

      await this.assertNoOverlap(manager, provider.id, startAt, endAt);

      const appointment = manager.create(Appointment, {
        clientId,
        providerId: provider.id,
        serviceId: service.id,
        startAt,
        endAt,
        notes: dto.notes,
        status: AppointmentStatus.PENDING,
      });

      return manager.save(appointment);
    });
  }

  findMyAppointments(user: JwtPayload) {
    if (user.role === UserRole.PROVIDER) {
      return this.findProviderAppointments(user.sub);
    }

    return this.appointmentsRepository.find({
      where: { clientId: user.sub },
      relations: { provider: true, service: true },
      order: { startAt: "DESC" },
    });
  }

  async findProviderAppointments(providerUserId: string) {
    const provider = await this.providersService.findMyProfile(providerUserId);

    return this.appointmentsRepository.find({
      where: { providerId: provider.id },
      relations: { client: true, service: true },
      order: { startAt: "DESC" },
    });
  }

  async findByIdOrFail(id: string) {
    const appointment = await this.appointmentsRepository.findOne({
      where: { id },
      relations: { client: true, provider: true, service: true },
    });

    if (!appointment) {
      throw new NotFoundException("Appointment not found");
    }

    return appointment;
  }

  private async transition(
    user: JwtPayload,
    id: string,
    action: "approve" | "reject" | "complete" | "cancel",
    reason?: string,
  ) {
    return this.appointmentsRepository.manager.transaction(async (manager) => {
      const appointment = await manager.getRepository(Appointment).findOne({
        where: { id },
        lock: { mode: "pessimistic_write" },
      });
      if (!appointment) throw new NotFoundException("Appointment not found");
      if (action === "cancel" && user.role === UserRole.CLIENT) {
        if (appointment.clientId !== user.sub) {
          throw new ForbiddenException(
            "You can cancel only your own appointments",
          );
        }
      } else {
        await this.ensureProviderOrAdmin(user, appointment.providerId);
      }
      const allowed =
        action === "complete"
          ? [AppointmentStatus.CONFIRMED]
          : action === "cancel"
            ? [AppointmentStatus.PENDING, AppointmentStatus.CONFIRMED]
            : [AppointmentStatus.PENDING];
      if (!allowed.includes(appointment.status)) {
        throw new BadRequestException("Invalid appointment status transition");
      }
      if (action === "complete" && appointment.endAt > new Date()) {
        throw new BadRequestException("Appointment has not finished yet");
      }
      const targets = {
        approve: AppointmentStatus.CONFIRMED,
        reject: AppointmentStatus.REJECTED,
        complete: AppointmentStatus.COMPLETED,
        cancel:
          user.role === UserRole.PROVIDER
            ? AppointmentStatus.CANCELLED_BY_PROVIDER
            : AppointmentStatus.CANCELLED_BY_CLIENT,
      };
      appointment.status = targets[action];
      if (action === "cancel") appointment.cancellationReason = reason;
      return manager.save(appointment);
    });
  }

  approve(user: JwtPayload, id: string) {
    return this.transition(user, id, "approve");
  }
  reject(user: JwtPayload, id: string) {
    return this.transition(user, id, "reject");
  }
  complete(user: JwtPayload, id: string) {
    return this.transition(user, id, "complete");
  }
  cancel(user: JwtPayload, id: string, dto: CancelAppointmentDto) {
    return this.transition(user, id, "cancel", dto.reason);
  }

  async getAvailableSlots(providerId: string, serviceId: string, date: string) {
    const provider = await this.providersService.findByIdOrFail(providerId);

    if (!provider.isVerified) {
      throw new BadRequestException("Provider is not verified yet");
    }

    const service = await this.servicesService.findByIdOrFail(serviceId);

    if (service.providerId !== provider.id || !service.isActive) {
      throw new BadRequestException("Service does not belong to this provider");
    }

    const selectedDate = new Date(date);
    const weekday = WEEKDAYS[selectedDate.getUTCDay()];
    const workingHour = await this.workingHoursService.findByProviderAndDay(
      providerId,
      weekday,
    );

    const dayStart = this.combineDateAndTime(date, workingHour.startTime);
    const dayEnd = this.combineDateAndTime(date, workingHour.endTime);

    const existingAppointments = await this.appointmentsRepository
      .createQueryBuilder("a")
      .where("a.providerId = :providerId", { providerId })
      .andWhere("a.status NOT IN (:...excluded)", {
        excluded: [
          AppointmentStatus.REJECTED,
          AppointmentStatus.CANCELLED_BY_CLIENT,
          AppointmentStatus.CANCELLED_BY_PROVIDER,
        ],
      })
      .andWhere("a.startAt < :dayEnd AND a.endAt > :dayStart", {
        dayStart,
        dayEnd,
      })
      .getMany();

    const slots = generateAvailableSlots(
      dayStart,
      dayEnd,
      service.durationMinutes,
      existingAppointments,
    );

    return { providerId, serviceId, date, slots };
  }

  // Bazaning o'zida kesishishni tekshiramiz (hamma bronni JS'ga yuklab o'tirmaymiz)
  private async assertNoOverlap(
    manager: EntityManager,
    providerId: string,
    startAt: Date,
    endAt: Date,
  ) {
    const overlapCount = await manager
      .getRepository(Appointment)
      .createQueryBuilder("a")
      .where("a.provider_id = :providerId", { providerId })
      .andWhere("a.status NOT IN (:...excluded)", {
        excluded: [
          AppointmentStatus.REJECTED,
          AppointmentStatus.CANCELLED_BY_CLIENT,
          AppointmentStatus.CANCELLED_BY_PROVIDER,
        ],
      })
      .andWhere("a.start_at < :endAt AND a.end_at > :startAt", {
        startAt,
        endAt,
      })
      .getCount();

    if (overlapCount > 0) {
      throw new BadRequestException(
        "This time slot overlaps with another appointment",
      );
    }
  }

  private async ensureInsideWorkingHours(
    providerId: string,
    startAt: Date,
    endAt: Date,
  ) {
    const weekday = WEEKDAYS[startAt.getUTCDay()];
    const workingHour = await this.workingHoursService.findByProviderAndDay(
      providerId,
      weekday,
    );

    const date = startAt.toISOString().slice(0, 10);
    const workingStart = this.combineDateAndTime(date, workingHour.startTime);
    const workingEnd = this.combineDateAndTime(date, workingHour.endTime);

    if (startAt < workingStart || endAt > workingEnd) {
      throw new BadRequestException(
        "Appointment must be inside provider working hours",
      );
    }
  }

  private async ensureProviderOrAdmin(user: JwtPayload, providerId: string) {
    if (user.role === UserRole.ADMIN) {
      return;
    }

    const provider = await this.providersService.findMyProfile(user.sub);

    if (provider.id !== providerId) {
      throw new ForbiddenException(
        "You can manage only your own provider appointments",
      );
    }
  }

 
  private combineDateAndTime(date: string, time: string) {
    const cleanDate = date.slice(0, 10);
    const cleanTime = time.length === 5 ? `${time}:00` : time.slice(0, 8);
    return new Date(`${cleanDate}T${cleanTime}.000Z`);
  }
}
