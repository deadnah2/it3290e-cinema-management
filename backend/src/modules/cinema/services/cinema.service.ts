import { Injectable } from '@nestjs/common';

import { CConflictException } from '@shared/custom-http-exception';

import { PrismaService } from '@src/prisma/prisma.service';

import { CreateCinemaDto } from '../dto/create-cinema.dto';
import { UpdateCinemaDto } from '../dto/update-cinema.dto';

@Injectable()
export class CinemaService {
  constructor(private readonly prisma: PrismaService) {}

  getListCinema() {
    return this.prisma.cinema.findMany({ orderBy: { cinemaId: 'asc' } });
  }

  // Không có rạp thì findUniqueOrThrow ném lỗi, bộ lọc lỗi trả 404
  async getCinema(cinemaId: number) {
    const cinema = await this.prisma.cinema.findUniqueOrThrow({
      where: { cinemaId },
    });
    // Đọc bằng SQL để room_type ra 2D, 3D, IMAX như format của suất, Prisma đọc thì ra F2D
    const rooms = await this.prisma.$queryRaw<object[]>`
      SELECT room_id AS "roomId", name, room_type AS "roomType"
      FROM room
      WHERE cinema_id = ${cinemaId}
      ORDER BY room_id
    `;

    return { ...cinema, rooms };
  }

  createCinema(dto: CreateCinemaDto) {
    return this.prisma.cinema.create({ data: dto });
  }

  updateCinema(cinemaId: number, dto: UpdateCinemaDto) {
    return this.prisma.cinema.update({ where: { cinemaId }, data: dto });
  }

  // Phòng giữ lịch sử suất và vé, nhân viên giữ lịch sử bán và soát vé, nên rạp còn những thứ này thì không xoá
  async deleteCinema(cinemaId: number) {
    const cinema = await this.prisma.cinema.findUniqueOrThrow({
      where: { cinemaId },
      include: { _count: { select: { rooms: true, employees: true } } },
    });
    if (cinema._count.rooms > 0 || cinema._count.employees > 0) {
      throw new CConflictException(
        CinemaService.name,
        `Rạp còn ${cinema._count.rooms} phòng và ${cinema._count.employees} nhân viên, không xoá được`,
      );
    }

    await this.prisma.cinema.delete({ where: { cinemaId } });
  }
}
