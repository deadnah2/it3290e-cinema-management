import { Injectable } from '@nestjs/common';

import { PrismaService } from '@src/prisma/prisma.service';

@Injectable()
export class CinemaService {
  constructor(private readonly prisma: PrismaService) {}

  getListCinema() {
    return this.prisma.cinema.findMany({ orderBy: { cinemaId: 'asc' } });
  }

  // Không có rạp thì findUniqueOrThrow ném lỗi, bộ lọc lỗi trả 404
  getCinema(cinemaId: number) {
    return this.prisma.cinema.findUniqueOrThrow({ where: { cinemaId } });
  }
}
