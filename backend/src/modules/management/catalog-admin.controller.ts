import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  ParseIntPipe,
  Post,
  UseInterceptors,
} from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';

import {
  CBadRequestException,
  CConflictException,
} from '@shared/custom-http-exception';

import { JwtAuth } from '@src/decorators/jwt-auth.decorator';
import { Roles } from '@src/decorators/roles.decorator';
import { TransformResponseInterceptor } from '@src/interceptors/transform-response.interceptor';
import { PrismaService } from '@src/prisma/prisma.service';

import {
  CinemaDto,
  FilmDto,
  GenreDto,
  ProductDto,
  SeatTypeDto,
  TicketTypeDto,
  VoucherDto,
} from './management.dto';

@Controller('management/catalog')
@ApiTags('Admin')
@ApiBearerAuth()
@JwtAuth()
@Roles('admin')
@UseInterceptors(TransformResponseInterceptor)
export class CatalogAdminController {
  constructor(private readonly db: PrismaService) {}

  @Get()
  async catalog() {
    const [
      movies,
      cinemas,
      genres,
      products,
      vouchers,
      ticketTypes,
      seatTypes,
    ] = await Promise.all([
      this.db.movie.findMany({
        orderBy: { movieId: 'desc' },
        include: { movieGenres: true, _count: { select: { showtimes: true } } },
      }),
      this.db.cinema.findMany({
        orderBy: { cinemaId: 'asc' },
        include: { _count: { select: { rooms: true, employees: true } } },
      }),
      this.db.genre.findMany({
        orderBy: { name: 'asc' },
        include: { _count: { select: { movieGenres: true } } },
      }),
      this.db.product.findMany({ orderBy: { productId: 'desc' } }),
      this.db.voucher.findMany({
        orderBy: { voucherId: 'desc' },
        include: {
          _count: { select: { bookings: { where: { status: 'paid' } } } },
        },
      }),
      this.db.ticketType.findMany({ orderBy: { ticketTypeId: 'asc' } }),
      this.db.seatType.findMany({
        orderBy: { seatTypeId: 'asc' },
        include: { _count: { select: { seats: true } } },
      }),
    ]);
    return {
      movies,
      cinemas,
      genres,
      products,
      vouchers,
      ticketTypes,
      seatTypes,
    };
  }

  @Post('movies')
  film(@Body() dto: FilmDto) {
    const { id, genreIds, title, durationMin, ageRating, releaseDate } = dto;
    const data = {
      title,
      durationMin,
      ageRating,
      releaseDate: new Date(releaseDate),
      description: dto.description ?? null,
      language: dto.language ?? null,
      director: dto.director ?? null,
      posterUrl: dto.posterUrl ?? null,
      trailerUrl: dto.trailerUrl ?? null,
    };
    const create = genreIds.map((genreId) => ({ genreId }));
    return id
      ? this.db.movie.update({
          where: { movieId: id },
          data: { ...data, movieGenres: { deleteMany: {}, create } },
        })
      : this.db.movie.create({ data: { ...data, movieGenres: { create } } });
  }

  @Post('cinemas')
  cinema(@Body() { id, name, address, city, hotline }: CinemaDto) {
    const data = { name, address, city, hotline: hotline ?? null };
    return id
      ? this.db.cinema.update({ where: { cinemaId: id }, data })
      : this.db.cinema.create({ data });
  }
  @Post('genres')
  genre(@Body() { id, name }: GenreDto) {
    return id
      ? this.db.genre.update({ where: { genreId: id }, data: { name } })
      : this.db.genre.create({ data: { name } });
  }
  @Post('ticketTypes')
  ticket(@Body() { id, name, discount, description }: TicketTypeDto) {
    const data = { name, discount, description: description ?? null };
    return id
      ? this.db.ticketType.update({ where: { ticketTypeId: id }, data })
      : this.db.ticketType.create({ data });
  }
  @Post('seatTypes')
  async seat(@Body() { id, name, surcharge, isCouple }: SeatTypeDto) {
    const data = { name, surcharge, isCouple };
    if (!id) return this.db.seatType.create({ data });
    const previous = await this.db.seatType.findUniqueOrThrow({
      where: { seatTypeId: id },
      include: { _count: { select: { seats: true } } },
    });
    if (previous.isCouple !== isCouple && previous._count.seats)
      throw new CConflictException(
        'SeatType',
        'TYPE_IN_USE: Loại ghế đã được dùng',
      );
    return this.db.seatType.update({ where: { seatTypeId: id }, data });
  }
  @Post('products')
  product(@Body() { id, name, price, category, isActive }: ProductDto) {
    const data = { name, price, category, isActive };
    return id
      ? this.db.product.update({ where: { productId: id }, data })
      : this.db.product.create({ data });
  }
  @Post('vouchers')
  async voucher(@Body() dto: VoucherDto) {
    const {
      id,
      code,
      discountType,
      discountValue,
      minOrderAmount,
      usageLimit,
      description,
    } = dto;
    const startDate = new Date(dto.startDate),
      endDate = new Date(dto.endDate);
    if (
      endDate <= startDate ||
      (discountType === 'percent' && discountValue > 100)
    )
      throw new CBadRequestException(
        'Voucher',
        'VOUCHER_RANGE: Kiểm tra thời hạn và mức giảm',
      );
    if (
      id &&
      usageLimit &&
      usageLimit <
        (await this.db.booking.count({
          where: { voucherId: id, status: 'paid' },
        }))
    )
      throw new CBadRequestException(
        'Voucher',
        'VOUCHER_LIMIT: Đã dùng quá số lượt mới',
      );
    const data = {
      code: code.toUpperCase(),
      discountType,
      discountValue,
      minOrderAmount,
      usageLimit: usageLimit ?? null,
      description: description ?? null,
      startDate,
      endDate,
    };
    return id
      ? this.db.voucher.update({ where: { voucherId: id }, data })
      : this.db.voucher.create({ data });
  }

  @Delete(':collection/:id')
  async remove(
    @Param('collection') collection: string,
    @Param('id', ParseIntPipe) id: number,
  ) {
    // Khoá ngoại giữ lại các bản ghi đã phát sinh giao dịch.
    switch (collection) {
      case 'movies':
        await this.db.$transaction([
          this.db.movieGenre.deleteMany({ where: { movieId: id } }),
          this.db.movie.delete({ where: { movieId: id } }),
        ]);
        break;
      case 'genres':
        await this.db.genre.delete({ where: { genreId: id } });
        break;
      case 'ticketTypes':
        await this.db.ticketType.delete({ where: { ticketTypeId: id } });
        break;
      case 'seatTypes':
        await this.db.seatType.delete({ where: { seatTypeId: id } });
        break;
      case 'vouchers':
        await this.db.voucher.delete({ where: { voucherId: id } });
        break;
      case 'products':
        await this.db.product.delete({ where: { productId: id } });
        break;
      case 'cinemas':
        await this.db.cinema.delete({ where: { cinemaId: id } });
        break;
      default:
        throw new CBadRequestException('Catalog', 'Danh mục không hợp lệ');
    }
    return { id };
  }
}
