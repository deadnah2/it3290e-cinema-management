import { Injectable } from '@nestjs/common';

import { Prisma } from '@prisma/client';

import {
  CBadRequestException,
  CConflictException,
} from '@shared/custom-http-exception';

import { PrismaService } from '@src/prisma/prisma.service';

import { CreateMovieDto } from '../dto/create-movie.dto';
import { GetMoviesDto } from '../dto/get-movies.dto';
import { UpdateMovieDto } from '../dto/update-movie.dto';
import { MovieStatus } from '../enums/movie-status.enum';

// Kèm thể loại của phim, sắp theo id thể loại
const MOVIE_GENRES = {
  movieGenres: {
    select: { genre: true },
    orderBy: { genreId: 'asc' },
  },
} satisfies Prisma.MovieInclude;

@Injectable()
export class MovieService {
  constructor(private readonly prisma: PrismaService) {}

  async getListMovie(query: GetMoviesDto) {
    // Ngày hôm nay theo giờ Việt Nam, so với release_date kiểu DATE
    const today = new Date(
      new Date(Date.now() + 7 * 60 * 60 * 1000).toISOString().slice(0, 10),
    );

    const where: Prisma.MovieWhereInput = {};
    if (query.search) {
      where.title = { contains: query.search, mode: 'insensitive' };
    }
    if (query.genreId) {
      where.movieGenres = { some: { genreId: query.genreId } };
    }
    if (query.status === MovieStatus.NOW_SHOWING) {
      where.releaseDate = { lte: today };
      where.showtimes = {
        some: { status: 'scheduled', startTime: { gt: new Date() } },
      };
    }
    if (query.status === MovieStatus.COMING_SOON) {
      where.releaseDate = { gt: today };
    }

    const movies = await this.prisma.movie.findMany({
      where,
      include: MOVIE_GENRES,
      orderBy: { releaseDate: 'desc' },
    });

    return movies.map(({ movieGenres, ...movie }) => ({
      ...movie,
      genres: movieGenres.map((item) => item.genre),
    }));
  }

  // nextShowtime là giờ bắt đầu của suất sắp chiếu gần nhất, web mở lịch chiếu đúng ngày đó; chưa có suất thì null
  async getMovie(movieId: number) {
    const movie = await this.prisma.movie.findUniqueOrThrow({
      where: { movieId },
      include: {
        ...MOVIE_GENRES,
        showtimes: {
          where: { status: 'scheduled', startTime: { gt: new Date() } },
          select: { startTime: true },
          orderBy: { startTime: 'asc' },
          take: 1,
        },
      },
    });
    const { movieGenres, showtimes, ...fields } = movie;

    return {
      ...fields,
      genres: movieGenres.map((item) => item.genre),
      nextShowtime: showtimes[0]?.startTime ?? null,
    };
  }

  async createMovie(dto: CreateMovieDto) {
    const { genreIds, releaseDate, ...fields } = dto;
    await this.checkGenresExist(genreIds);

    const movie = await this.prisma.movie.create({
      data: {
        ...fields,
        releaseDate: new Date(releaseDate),
        movieGenres: {
          createMany: { data: genreIds.map((genreId) => ({ genreId })) },
        },
      },
    });

    return this.getMovie(movie.movieId);
  }

  // Đổi thời lượng, ngày khởi chiếu thì trg_movie_after_update kiểm lại các suất của phim
  async updateMovie(movieId: number, dto: UpdateMovieDto) {
    const { genreIds, releaseDate, ...fields } = dto;
    if (genreIds) {
      await this.checkGenresExist(genreIds);
    }

    // Gửi genreIds thì thay toàn bộ thể loại: xoá hết rồi thêm lại
    await this.prisma.movie.update({
      where: { movieId },
      data: {
        ...fields,
        releaseDate: releaseDate && new Date(releaseDate),
        movieGenres: genreIds && {
          deleteMany: {},
          createMany: { data: genreIds.map((genreId) => ({ genreId })) },
        },
      },
    });

    return this.getMovie(movieId);
  }

  async deleteMovie(movieId: number) {
    await this.prisma.movie.findUniqueOrThrow({ where: { movieId } });
    if ((await this.prisma.showtime.count({ where: { movieId } })) > 0) {
      throw new CConflictException(
        MovieService.name,
        'Phim đã có suất chiếu, không xoá được',
      );
    }

    // movie_genre trỏ tới phim bằng khoá ngoại RESTRICT nên xoá trước
    await this.prisma.$transaction([
      this.prisma.movieGenre.deleteMany({ where: { movieId } }),
      this.prisma.movie.delete({ where: { movieId } }),
    ]);
  }

  // Thể loại không có thì báo 400, không để rơi xuống lỗi khoá ngoại 409
  private async checkGenresExist(genreIds: number[]) {
    const count = await this.prisma.genre.count({
      where: { genreId: { in: genreIds } },
    });
    if (count !== genreIds.length) {
      throw new CBadRequestException(
        MovieService.name,
        'Có thể loại không tồn tại',
      );
    }
  }
}
