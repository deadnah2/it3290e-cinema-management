import { Injectable } from '@nestjs/common';

import { ShowtimeStatus } from '@prisma/client';

import {
  CBadRequestException,
  CForbiddenException,
} from '@shared/custom-http-exception';

import { IJwtPayload } from '@modules/auth/interfaces/jwt-payload.interface';

import { PrismaService } from '@src/prisma/prisma.service';

import { CreateShowtimeDto } from '../dto/create-showtime.dto';
import { GetManageShowtimesDto } from '../dto/get-manage-showtimes.dto';
import { GetShowtimesDto } from '../dto/get-showtimes.dto';
import { UpdateShowtimeDto } from '../dto/update-showtime.dto';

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

  async getListSeat(showtimeId: number) {
    // Không có suất thì findUniqueOrThrow ném lỗi, bộ lọc lỗi trả 404
    await this.prisma.showtime.findUniqueOrThrow({ where: { showtimeId } });

    // Mọi ghế của phòng chiếu suất này, ghế nào có vé thì nối sang vé và đơn
    // Đơn chờ thanh toán đã quá hạn giữ ghế thì coi ghế là trống, không chờ job dọn đơn
    return this.prisma.$queryRaw`
      SELECT se.seat_id AS "seatId",
             se.seat_row AS "seatRow",
             se.seat_number AS "seatNumber",
             st.name AS "seatType",
             st.surcharge,
             st.is_couple AS "isCouple",
             CASE
               WHEN b.status = 'paid' THEN 'sold'
               WHEN b.status = 'pending'
                AND b.created_at > now() - fn_booking_hold_minutes() * interval '1 minute' THEN 'held'
               WHEN NOT se.is_active THEN 'inactive'
               ELSE 'available'
             END AS status
      FROM showtime s
      JOIN seat se        ON se.room_id = s.room_id
      JOIN seat_type st   ON st.seat_type_id = se.seat_type_id
      LEFT JOIN ticket t  ON t.showtime_id = s.showtime_id AND t.seat_id = se.seat_id
      LEFT JOIN booking b ON b.booking_id = t.booking_id
      WHERE s.showtime_id = ${showtimeId}
      ORDER BY se.seat_row, se.seat_number
    `;
  }

  // Quản lý luôn xem rạp mình, admin xem mọi rạp hoặc lọc theo cinemaId
  getListManageShowtime(user: IJwtPayload, query: GetManageShowtimesDto) {
    const from = new Date(`${query.from}T00:00:00+07:00`);
    const to = new Date(
      new Date(`${query.to}T00:00:00+07:00`).getTime() + 24 * 60 * 60 * 1000,
    );

    return this.queryManageShowtimes({
      showtimeId: null,
      cinemaId:
        user.role === 'admin' ? (query.cinemaId ?? null) : user.cinemaId,
      from,
      to,
      status: query.status ?? null,
    });
  }

  // Trùng giờ, phòng không chiếu được định dạng, trước ngày khởi chiếu: trigger trên showtime RAISE
  async createShowtime(user: IJwtPayload, dto: CreateShowtimeDto) {
    this.checkFutureStart(dto.startTime);
    await this.checkRoomInCinema(user, dto.roomId);

    // Không truyền end_time: trigger BEFORE INSERT tự gán trước khi kiểm NOT NULL
    const [{ showtimeId }] = await this.prisma.$queryRaw<
      { showtimeId: number }[]
    >`
      INSERT INTO showtime (movie_id, room_id, start_time, format, language_version, base_price)
      VALUES (
        ${dto.movieId}::int,
        ${dto.roomId}::int,
        ${dto.startTime},
        ${dto.format}::screen_format,
        ${dto.languageVersion}::language_version,
        ${dto.basePrice}::int
      )
      RETURNING showtime_id AS "showtimeId"
    `;

    return this.getManageShowtime(showtimeId);
  }

  // Suất đã có vé mà đổi phòng, giờ, phim, định dạng thì trigger RAISE SHOWTIME_HAS_TICKETS
  async updateShowtime(
    user: IJwtPayload,
    showtimeId: number,
    dto: UpdateShowtimeDto,
  ) {
    const showtime = await this.prisma.showtime.findUniqueOrThrow({
      where: { showtimeId },
      include: { room: true },
    });
    if (user.role !== 'admin' && showtime.room.cinemaId !== user.cinemaId) {
      throw new CForbiddenException(
        ShowtimeService.name,
        'Suất của rạp khác, quản lý rạp này không sửa được',
      );
    }
    if (dto.startTime) {
      this.checkFutureStart(dto.startTime);
    }
    if (dto.roomId) {
      await this.checkRoomInCinema(user, dto.roomId);
    }

    // Trường không gửi thì COALESCE giữ giá trị cũ
    await this.prisma.$executeRaw`
      UPDATE showtime
      SET movie_id = COALESCE(${dto.movieId ?? null}::int, movie_id),
          room_id = COALESCE(${dto.roomId ?? null}::int, room_id),
          start_time = COALESCE(${dto.startTime ?? null}::timestamptz, start_time),
          format = COALESCE(${dto.format ?? null}::screen_format, format),
          language_version = COALESCE(${dto.languageVersion ?? null}::language_version, language_version),
          base_price = COALESCE(${dto.basePrice ?? null}::int, base_price)
      WHERE showtime_id = ${showtimeId}
    `;

    return this.getManageShowtime(showtimeId);
  }

  // sp_cancel_showtime kiểm rạp, suất đã huỷ, đã kết thúc; hoàn tiền, trả điểm, huỷ đơn chờ
  async cancelShowtime(user: IJwtPayload, showtimeId: number) {
    const [{ cancelled_count: cancelledCount }] = await this.prisma.$queryRaw<
      { cancelled_count: number }[]
    >`CALL sp_cancel_showtime(${showtimeId}::int, ${user.sub}::int, NULL)`;

    return { ...(await this.getManageShowtime(showtimeId)), cancelledCount };
  }

  private async getManageShowtime(showtimeId: number) {
    const [showtime] = await this.queryManageShowtimes({
      showtimeId,
      cinemaId: null,
      from: null,
      to: null,
      status: null,
    });

    return showtime;
  }

  // format lấy thẳng từ DB nên là 2D, 3D, IMAX; ticketCount > 0 thì không đổi được phòng, giờ, phim, định dạng
  private queryManageShowtimes(filter: {
    showtimeId: number | null;
    cinemaId: number | null;
    from: Date | null;
    to: Date | null;
    status: ShowtimeStatus | null;
  }) {
    return this.prisma.$queryRaw<object[]>`
      SELECT s.showtime_id AS "showtimeId",
             s.start_time AS "startTime",
             s.end_time AS "endTime",
             s.format,
             s.language_version AS "languageVersion",
             s.base_price AS "basePrice",
             s.status,
             m.movie_id AS "movieId",
             m.title,
             r.room_id AS "roomId",
             r.name AS "roomName",
             c.cinema_id AS "cinemaId",
             c.name AS "cinemaName",
             count(t.ticket_id)::int AS "ticketCount"
      FROM showtime s
      JOIN movie m       ON m.movie_id = s.movie_id
      JOIN room r        ON r.room_id = s.room_id
      JOIN cinema c      ON c.cinema_id = r.cinema_id
      LEFT JOIN ticket t ON t.showtime_id = s.showtime_id
      WHERE (${filter.showtimeId}::int IS NULL OR s.showtime_id = ${filter.showtimeId})
        AND (${filter.cinemaId}::int IS NULL OR c.cinema_id = ${filter.cinemaId})
        AND (${filter.from}::timestamptz IS NULL OR s.start_time >= ${filter.from})
        AND (${filter.to}::timestamptz IS NULL OR s.start_time < ${filter.to})
        AND (${filter.status}::showtime_status IS NULL OR s.status = ${filter.status}::showtime_status)
      GROUP BY s.showtime_id, m.movie_id, r.room_id, c.cinema_id
      ORDER BY s.start_time, r.room_id
    `;
  }

  private checkFutureStart(startTime: Date) {
    if (startTime <= new Date()) {
      throw new CBadRequestException(
        ShowtimeService.name,
        'Giờ bắt đầu phải sau thời điểm hiện tại',
      );
    }
  }

  // Quản lý chỉ xếp suất vào phòng rạp mình; phòng không có thì để trigger báo ROOM_NOT_FOUND
  private async checkRoomInCinema(user: IJwtPayload, roomId: number) {
    if (user.role === 'admin') {
      return;
    }
    const room = await this.prisma.room.findUnique({ where: { roomId } });
    if (room && room.cinemaId !== user.cinemaId) {
      throw new CForbiddenException(
        ShowtimeService.name,
        'Phòng của rạp khác, quản lý rạp này không xếp suất được',
      );
    }
  }
}
