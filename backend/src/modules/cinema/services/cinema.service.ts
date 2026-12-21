import { Injectable } from '@nestjs/common';

import { PrismaService } from '@src/prisma/prisma.service';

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
}
