import { Injectable } from '@nestjs/common';

import { PrismaService } from '@src/prisma/prisma.service';

import { GetShowtimesDto } from '../dto/get-showtimes.dto';

@Injectable()
export class ShowtimeService {
  constructor(private readonly prisma: PrismaService) {}

  async getListShowtime(query: GetShowtimesDto) {
    // Đầu và cuối ngày đã chọn theo giờ Việt Nam
    const dayStart = new Date(`${query.date}T00:00:00+07:00`);
    const dayEnd = new Date(dayStart.getTime() + 24 * 60 * 60 * 1000);
    const movieId = query.movieId ?? null;
    const cinemaId = query.cinemaId ?? null;

    // Mỗi rạp một dòng, các suất của rạp gom thành mảng sắp theo giờ
    // Giờ in theo UTC dạng ...Z cho giống các API khác
    return this.prisma.$queryRaw`
      SELECT c.cinema_id AS "cinemaId",
             c.name,
             c.address,
             json_agg(
               json_build_object(
                 'showtimeId', s.showtime_id,
                 'startTime', to_char(s.start_time AT TIME ZONE 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"'),
                 'endTime', to_char(s.end_time AT TIME ZONE 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"'),
                 'format', s.format,
                 'languageVersion', s.language_version,
                 'basePrice', s.base_price,
                 'roomName', r.name,
                 'movie', json_build_object(
                   'movieId', m.movie_id,
                   'title', m.title,
                   'ageRating', m.age_rating,
                   'posterUrl', m.poster_url
                 )
               )
               ORDER BY s.start_time, r.room_id
             ) AS showtimes
      FROM cinema c
      JOIN room r     ON r.cinema_id = c.cinema_id
      JOIN showtime s ON s.room_id   = r.room_id
      JOIN movie m    ON m.movie_id  = s.movie_id
      WHERE s.status = 'scheduled'
        AND s.start_time > now()
        AND s.start_time >= ${dayStart}
        AND s.start_time < ${dayEnd}
        AND (${movieId}::int IS NULL OR s.movie_id = ${movieId})
        AND (${cinemaId}::int IS NULL OR c.cinema_id = ${cinemaId})
      GROUP BY c.cinema_id
      ORDER BY c.cinema_id
    `;
  }
}
