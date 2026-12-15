import { Injectable } from '@nestjs/common';

import { PrismaService } from '@src/prisma/prisma.service';

@Injectable()
export class CatalogService {
  constructor(private readonly prisma: PrismaService) {}

  getListGenre() {
    return this.prisma.genre.findMany({ orderBy: { genreId: 'asc' } });
  }

  getListSeatType() {
    return this.prisma.seatType.findMany({ orderBy: { seatTypeId: 'asc' } });
  }

  getListTicketType() {
    return this.prisma.ticketType.findMany({
      orderBy: { ticketTypeId: 'asc' },
    });
  }

  // Món đã ngừng bán thì khách không chọn được nên không trả về
  getListProduct() {
    return this.prisma.product.findMany({
      where: { isActive: true },
      select: { productId: true, name: true, category: true, price: true },
      orderBy: { productId: 'asc' },
    });
  }
}
