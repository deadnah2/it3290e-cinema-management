import { Injectable } from '@nestjs/common';

import { Prisma } from '@prisma/client';

import { PrismaService } from '@src/prisma/prisma.service';

import { GetMoviesDto } from '../dto/get-movies.dto';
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
}
