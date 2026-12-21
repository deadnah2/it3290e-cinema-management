import {
  Body,
  Controller,
  Get,
  Param,
  ParseIntPipe,
  Post,
  Query,
  UseInterceptors,
} from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';

import bcrypt from 'bcryptjs';

import {
  CBadRequestException,
  CConflictException,
  CForbiddenException,
} from '@shared/custom-http-exception';

import { IJwtPayload } from '@modules/auth/interfaces/jwt-payload.interface';

import { CurrentUser } from '@src/decorators/current-user.decorator';
import { JwtAuth } from '@src/decorators/jwt-auth.decorator';
import { Roles } from '@src/decorators/roles.decorator';
import { TransformResponseInterceptor } from '@src/interceptors/transform-response.interceptor';
import { PrismaService } from '@src/prisma/prisma.service';

import {
  DayDto,
  RoomDto,
  SeatDto,
  ShowtimeDto,
  StaffDto,
} from './management.dto';

const staffFields = {
  employeeId: true,
  cinemaId: true,
  fullName: true,
  email: true,
  phone: true,
  hiredDate: true,
  isActive: true,
} as const;
function branch(user: IJwtPayload) {
  if (!user.cinemaId)
    throw new CForbiddenException('Management', 'Không thuộc rạp');
  return user.cinemaId;
}

@Controller('management')
@ApiTags('Manager')
@ApiBearerAuth()
@JwtAuth()
@Roles('manager')
@UseInterceptors(TransformResponseInterceptor)
export class VenueController {
  constructor(private readonly db: PrismaService) {}

  @Get('venue')
  async venue(@CurrentUser() user: IJwtPayload) {
    const cinemaId = branch(user);
    const [rooms, staff, seatTypes, movies] = await Promise.all([
      this.db.room.findMany({
        where: { cinemaId },
        orderBy: { name: 'asc' },
        include: {
          seats: { orderBy: [{ seatRow: 'asc' }, { seatNumber: 'asc' }] },
        },
      }),
      this.db.employee.findMany({
        where: { cinemaId, role: 'staff' },
        select: staffFields,
        orderBy: { fullName: 'asc' },
      }),
      this.db.seatType.findMany({ orderBy: { seatTypeId: 'asc' } }),
      this.db.movie.findMany({
        select: {
          movieId: true,
          title: true,
          durationMin: true,
          releaseDate: true,
        },
        orderBy: { title: 'asc' },
      }),
    ]);
    return { rooms, staff, seatTypes, movies };
  }

  @Get('showtimes')
  shows(@CurrentUser() user: IJwtPayload, @Query() { date }: DayDto) {
    const start = new Date(date + 'T00:00:00+07:00');
    return this.db.showtime.findMany({
      where: {
        room: { cinemaId: branch(user) },
        startTime: { gte: start, lt: new Date(start.getTime() + 86400000) },
      },
      orderBy: [{ startTime: 'asc' }, { roomId: 'asc' }],
      include: {
        movie: { select: { title: true } },
        room: { select: { name: true } },
        _count: {
          select: {
            bookings: { where: { status: { in: ['paid', 'pending'] } } },
          },
        },
      },
    });
  }

  @Post('showtimes')
  async show(@CurrentUser() user: IJwtPayload, @Body() dto: ShowtimeDto) {
    const cinemaId = branch(user);
    const { id, roomId, movieId, languageVersion, format, basePrice } = dto;
    const startTime = new Date(dto.startTime);
    if (startTime.getTime() <= Date.now())
      throw new CBadRequestException(
        'Showtime',
        'PAST_SHOW: Suất phải ở tương lai',
      );
    await this.db.room.findFirstOrThrow({ where: { roomId, cinemaId } });
    const data = {
      roomId,
      movieId,
      languageVersion,
      format,
      basePrice,
      startTime,
    };
    // trg_showtime_before_write tính lại end_time, gồm 15 phút dọn phòng.
    if (!id)
      return this.db.showtime.create({ data: { ...data, endTime: startTime } });
    return this.db.showtime.update({
      where: {
        showtimeId: id,
        room: { cinemaId },
        status: 'scheduled',
        startTime: { gt: new Date() },
      },
      data,
    });
  }

  @Post('showtimes/:id/cancel')
  async cancel(
    @CurrentUser() user: IJwtPayload,
    @Param('id', ParseIntPipe) id: number,
  ) {
    await this.db.showtime.findFirstOrThrow({
      where: { showtimeId: id, room: { cinemaId: branch(user) } },
    });
    const [row] = await this.db.$queryRaw<
      { cancelled_count: number }[]
    >`CALL sp_cancel_showtime(${id}::int, ${user.sub}::int, NULL)`;
    return { cancelled: row.cancelled_count };
  }

  @Get('managers')
  @Roles('admin')
  async managers() {
    const [cinemas, staff] = await Promise.all([
      this.db.cinema.findMany({
        select: { cinemaId: true, name: true },
        orderBy: { name: 'asc' },
      }),
      this.db.employee.findMany({
        where: { role: 'manager' },
        select: staffFields,
        orderBy: { fullName: 'asc' },
      }),
    ]);
    return { cinemas, staff };
  }

  @Post('cinemas/:id/manager')
  @Roles('admin')
  async saveManager(
    @Param('id', ParseIntPipe) cinemaId: number,
    @Body() dto: StaffDto,
  ) {
    await this.db.cinema.findUniqueOrThrow({ where: { cinemaId } });
    return this.saveEmployee('manager', cinemaId, dto);
  }

  @Post('staff')
  saveStaff(@CurrentUser() user: IJwtPayload, @Body() dto: StaffDto) {
    return this.saveEmployee('staff', branch(user), dto);
  }

  private async saveEmployee(
    role: 'staff' | 'manager',
    cinemaId: number,
    dto: StaffDto,
  ) {
    const { id, fullName, phone, password, isActive } = dto;
    const data = {
      fullName,
      email: dto.email.toLowerCase(),
      phone: phone ?? null,
      hiredDate: new Date(dto.hiredDate),
      isActive,
    };
    if (id)
      return this.db.employee.update({
        where: { employeeId: id, cinemaId, role },
        data,
        select: staffFields,
      });
    if (!password)
      throw new CBadRequestException('Staff', 'Cần mật khẩu cho nhân viên mới');
    return this.db.employee.create({
      data: {
        ...data,
        cinemaId,
        role,
        passwordHash: await bcrypt.hash(password, 10),
      },
      select: staffFields,
    });
  }

  @Post('rooms')
  async room(@CurrentUser() user: IJwtPayload, @Body() dto: RoomDto) {
    const cinemaId = branch(user);
    const { id, name, roomType, rows, columns, seatTypeId } = dto;
    if (id) {
      const room = await this.db.room.findFirstOrThrow({
        where: { roomId: id, cinemaId },
      });
      if (
        room.roomType !== roomType &&
        (await this.db.showtime.count({
          where: {
            roomId: id,
            status: 'scheduled',
            endTime: { gt: new Date() },
          },
        }))
      )
        throw new CConflictException(
          'Room',
          'ROOM_IN_USE: Phòng đã có lịch chiếu',
        );
      return this.db.room.update({
        where: { roomId: id, cinemaId },
        data: { name, roomType },
      });
    }
    if (!rows || !columns || !seatTypeId)
      throw new CBadRequestException('Room', 'Thiếu sơ đồ ghế');
    await this.db.seatType.findFirstOrThrow({
      where: { seatTypeId, isCouple: false },
    });
    const seats = Array.from({ length: rows * columns }, (_, index) => ({
      seatRow: String.fromCharCode(65 + Math.floor(index / columns)),
      seatNumber: (index % columns) + 1,
      seatTypeId,
    }));
    return this.db.room.create({
      data: {
        cinemaId,
        name,
        roomType,
        seats: { createMany: { data: seats } },
      },
    });
  }

  @Post('seats/:id')
  saveSeat(
    @CurrentUser() user: IJwtPayload,
    @Param('id', ParseIntPipe) id: number,
    @Body() dto: SeatDto,
  ) {
    const cinemaId = branch(user);
    return this.db.$transaction(
      async (tx) => {
        const seat = await tx.seat.findFirstOrThrow({
          where: { seatId: id, room: { cinemaId } },
          include: { seatType: true },
        });
        const next = await tx.seatType.findUniqueOrThrow({
          where: { seatTypeId: dto.seatTypeId },
        });
        const ids = [id];
        if (seat.seatType.isCouple || next.isCouple) {
          const partner = await tx.seat.findFirst({
            where: {
              roomId: seat.roomId,
              seatRow: seat.seatRow,
              seatNumber: seat.seatNumber + (seat.seatNumber % 2 ? 1 : -1),
            },
          });
          if (!partner)
            throw new CBadRequestException('Seat', 'NO_PAIR: Ghế thiếu cặp');
          ids.push(partner.seatId);
        }
        const seatId = { in: ids };
        if (
          await tx.ticket.count({
            where: {
              seatId,
              booking: {
                status: { in: ['paid', 'pending'] },
                showtime: { endTime: { gt: new Date() } },
              },
            },
          })
        )
          throw new CConflictException('Seat', 'SEAT_IN_USE: Ghế đã có vé');
        return tx.seat.updateMany({
          where: { seatId, roomId: seat.roomId },
          data: { seatTypeId: dto.seatTypeId, isActive: dto.isActive },
        });
      },
      { isolationLevel: 'Serializable' },
    );
  }
}
