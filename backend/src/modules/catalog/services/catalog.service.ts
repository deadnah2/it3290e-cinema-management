import { Injectable } from '@nestjs/common';

import { CConflictException } from '@shared/custom-http-exception';

import { PrismaService } from '@src/prisma/prisma.service';

import { CreateGenreDto } from '../dto/create-genre.dto';
import { CreateProductDto } from '../dto/create-product.dto';
import { CreateSeatTypeDto } from '../dto/create-seat-type.dto';
import { CreateTicketTypeDto } from '../dto/create-ticket-type.dto';
import { UpdateProductDto } from '../dto/update-product.dto';
import { UpdateSeatTypeDto } from '../dto/update-seat-type.dto';
import { UpdateTicketTypeDto } from '../dto/update-ticket-type.dto';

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

  getListManageProduct() {
    return this.prisma.product.findMany({ orderBy: { productId: 'asc' } });
  }

  createProduct(dto: CreateProductDto) {
    return this.prisma.product.create({ data: dto });
  }

  // Đổi giá chỉ áp cho đơn sau, đơn cũ đã chép giá lúc mua vào booking_product
  updateProduct(productId: number, dto: UpdateProductDto) {
    return this.prisma.product.update({ where: { productId }, data: dto });
  }

  // Tên trùng thì UNIQUE báo P2002, bộ lọc lỗi trả 409
  createGenre(dto: CreateGenreDto) {
    return this.prisma.genre.create({ data: dto });
  }

  updateGenre(genreId: number, dto: CreateGenreDto) {
    return this.prisma.genre.update({ where: { genreId }, data: dto });
  }

  async deleteGenre(genreId: number) {
    await this.prisma.genre.findUniqueOrThrow({ where: { genreId } });
    const movieCount = await this.prisma.movieGenre.count({
      where: { genreId },
    });
    if (movieCount > 0) {
      throw new CConflictException(
        CatalogService.name,
        `Thể loại đang gắn với ${movieCount} phim, không xoá được`,
      );
    }

    await this.prisma.genre.delete({ where: { genreId } });
  }

  createTicketType(dto: CreateTicketTypeDto) {
    return this.prisma.ticketType.create({ data: dto });
  }

  // Đổi mức giảm chỉ áp cho vé bán sau, vé cũ đã lưu giá lúc mua ở ticket.price
  updateTicketType(ticketTypeId: number, dto: UpdateTicketTypeDto) {
    return this.prisma.ticketType.update({
      where: { ticketTypeId },
      data: dto,
    });
  }

  async deleteTicketType(ticketTypeId: number) {
    await this.prisma.ticketType.findUniqueOrThrow({ where: { ticketTypeId } });
    const ticketCount = await this.prisma.ticket.count({
      where: { ticketTypeId },
    });
    if (ticketCount > 0) {
      throw new CConflictException(
        CatalogService.name,
        `Loại vé đã có ${ticketCount} vé bán ra, không xoá được`,
      );
    }

    await this.prisma.ticketType.delete({ where: { ticketTypeId } });
  }

  createSeatType(dto: CreateSeatTypeDto) {
    return this.prisma.seatType.create({ data: dto });
  }

  // Đổi phụ thu chỉ áp cho vé bán sau; ghế đôi bán theo cặp nên loại đã có ghế thì không đổi isCouple
  async updateSeatType(seatTypeId: number, dto: UpdateSeatTypeDto) {
    const seatType = await this.prisma.seatType.findUniqueOrThrow({
      where: { seatTypeId },
    });
    if (dto.isCouple !== undefined && dto.isCouple !== seatType.isCouple) {
      const seatCount = await this.prisma.seat.count({ where: { seatTypeId } });
      if (seatCount > 0) {
        throw new CConflictException(
          CatalogService.name,
          `Loại ghế đang dùng cho ${seatCount} ghế, không đổi được giữa ghế đơn và ghế đôi`,
        );
      }
    }

    return this.prisma.seatType.update({ where: { seatTypeId }, data: dto });
  }

  async deleteSeatType(seatTypeId: number) {
    await this.prisma.seatType.findUniqueOrThrow({ where: { seatTypeId } });
    const seatCount = await this.prisma.seat.count({ where: { seatTypeId } });
    if (seatCount > 0) {
      throw new CConflictException(
        CatalogService.name,
        `Loại ghế đang dùng cho ${seatCount} ghế, không xoá được`,
      );
    }

    await this.prisma.seatType.delete({ where: { seatTypeId } });
  }
}
