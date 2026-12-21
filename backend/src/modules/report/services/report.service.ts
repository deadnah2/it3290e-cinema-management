import { Injectable } from '@nestjs/common';

import { IJwtPayload } from '@modules/auth/interfaces/jwt-payload.interface';

import { PrismaService } from '@src/prisma/prisma.service';

import { GetReportDto } from '../dto/get-report.dto';
import { GetRevenueReportDto } from '../dto/get-revenue-report.dto';
import { GetTopMovieReportDto } from '../dto/get-top-movie-report.dto';

// Mọi báo cáo chỉ tính đơn đã trả và lọc theo giờ chiếu, không theo lúc đặt vé
@Injectable()
export class ReportService {
  constructor(private readonly prisma: PrismaService) {}

  // Đồ ăn không có view riêng nên lấy phần còn lại: thực thu cả đơn trừ doanh thu vé
  getRevenueReport(user: IJwtPayload, query: GetRevenueReportDto) {
    const { from, to, cinemaId } = this.buildFilter(user, query);
    const format = query.groupBy === 'month' ? 'YYYY-MM' : 'YYYY-MM-DD';

    // paid: gộp vé theo đơn để mỗi đơn một dòng
    // periods: mọi ngày hoặc tháng trong khoảng, LEFT JOIN để ngày không có đơn vẫn có dòng số 0
    return this.prisma.$queryRaw<object[]>`
      WITH paid AS (
        SELECT b.booking_id,
               v.start_time,
               b.total_amount,
               count(*) AS ticket_count,
               sum(v.revenue) AS ticket_revenue
        FROM v_ticket_revenue v
        JOIN booking b ON b.booking_id = v.booking_id
        WHERE v.start_time >= ${from}::timestamptz
          AND v.start_time < ${to}::timestamptz
          AND (${cinemaId}::int IS NULL OR v.cinema_id = ${cinemaId})
        GROUP BY b.booking_id, v.start_time
      ),
      periods AS (
        SELECT to_char(d, ${format}) AS period
        FROM generate_series(
          date_trunc(${query.groupBy}::text, ${query.from}::timestamp),
          ${query.to}::timestamp,
          ('1 ' || ${query.groupBy}::text)::interval
        ) d
      )
      SELECT pe.period,
             count(pa.booking_id)::int AS "bookingCount",
             COALESCE(sum(pa.ticket_count), 0)::int AS "ticketCount",
             COALESCE(round(sum(pa.ticket_revenue)), 0)::bigint AS "ticketRevenue",
             COALESCE(sum(pa.total_amount) - round(sum(pa.ticket_revenue)), 0)::bigint AS "productRevenue",
             COALESCE(sum(pa.total_amount), 0)::bigint AS "totalRevenue"
      FROM periods pe
      LEFT JOIN paid pa
        ON to_char(pa.start_time AT TIME ZONE 'Asia/Ho_Chi_Minh', ${format}) = pe.period
      GROUP BY pe.period
      ORDER BY pe.period
    `;
  }

  // Tiền theo giá lúc bán, chưa chia giảm giá của đơn
  getTopProductReport(user: IJwtPayload, query: GetReportDto) {
    const { from, to, cinemaId } = this.buildFilter(user, query);

    return this.prisma.$queryRaw<object[]>`
      SELECT p.product_id AS "productId",
             p.name,
             p.category,
             sum(bp.quantity)::int AS "quantity",
             sum(bp.quantity * bp.unit_price)::bigint AS "amount"
      FROM booking_product bp
      JOIN product p  ON p.product_id = bp.product_id
      JOIN booking b  ON b.booking_id = bp.booking_id
      JOIN showtime s ON s.showtime_id = b.showtime_id
      JOIN room r     ON r.room_id = s.room_id
      WHERE b.status = 'paid'
        AND s.start_time >= ${from}::timestamptz
        AND s.start_time < ${to}::timestamptz
        AND (${cinemaId}::int IS NULL OR r.cinema_id = ${cinemaId})
      GROUP BY p.product_id
      ORDER BY "quantity" DESC, "amount" DESC, p.product_id
    `;
  }

  // Mỗi suất chưa huỷ một dòng, tỉ lệ làm tròn 1 chữ số và ép float để JSON ra số
  getOccupancyReport(user: IJwtPayload, query: GetReportDto) {
    const { from, to, cinemaId } = this.buildFilter(user, query);

    return this.prisma.$queryRaw<object[]>`
      SELECT o.showtime_id AS "showtimeId",
             o.start_time AS "startTime",
             m.movie_id AS "movieId",
             m.title,
             c.cinema_id AS "cinemaId",
             c.name AS "cinemaName",
             r.name AS "roomName",
             o.seat_count AS "seatCount",
             o.sold_count AS "soldCount",
             o.checked_in_count AS "checkedInCount",
             round(o.occupancy_rate, 1)::float AS "occupancyRate"
      FROM v_showtime_occupancy o
      JOIN movie m  ON m.movie_id = o.movie_id
      JOIN room r   ON r.room_id = o.room_id
      JOIN cinema c ON c.cinema_id = o.cinema_id
      WHERE o.start_time >= ${from}::timestamptz
        AND o.start_time < ${to}::timestamptz
        AND (${cinemaId}::int IS NULL OR o.cinema_id = ${cinemaId})
      ORDER BY o.start_time, o.room_id
    `;
  }

  // LIMIT NULL nghĩa là không giới hạn nên không gửi limit thì ra mọi phim
  getTopMovieReport(user: IJwtPayload, query: GetTopMovieReportDto) {
    const { from, to, cinemaId } = this.buildFilter(user, query);

    return this.prisma.$queryRaw<object[]>`
      SELECT m.movie_id AS "movieId",
             m.title,
             count(*)::int AS "ticketCount",
             round(sum(v.revenue))::bigint AS "revenue"
      FROM v_ticket_revenue v
      JOIN movie m ON m.movie_id = v.movie_id
      WHERE v.start_time >= ${from}::timestamptz
        AND v.start_time < ${to}::timestamptz
        AND (${cinemaId}::int IS NULL OR v.cinema_id = ${cinemaId})
      GROUP BY m.movie_id
      ORDER BY "revenue" DESC, "ticketCount" DESC, m.movie_id
      LIMIT ${query.limit ?? null}::int
    `;
  }

  // Mỗi cặp loại vé và định dạng một dòng, cộng các dòng ra đúng tiền vé của /reports/revenue
  getTicketTypeReport(user: IJwtPayload, query: GetReportDto) {
    const { from, to, cinemaId } = this.buildFilter(user, query);

    return this.prisma.$queryRaw<object[]>`
      SELECT tt.ticket_type_id AS "ticketTypeId",
             tt.name AS "ticketTypeName",
             v.format,
             count(*)::int AS "ticketCount",
             round(sum(v.revenue))::bigint AS "revenue"
      FROM v_ticket_revenue v
      JOIN ticket_type tt ON tt.ticket_type_id = v.ticket_type_id
      WHERE v.start_time >= ${from}::timestamptz
        AND v.start_time < ${to}::timestamptz
        AND (${cinemaId}::int IS NULL OR v.cinema_id = ${cinemaId})
      GROUP BY tt.ticket_type_id, v.format
      ORDER BY tt.ticket_type_id, v.format
    `;
  }

  // Chỉ tính suất đã đóng cửa soát vé (30 phút sau giờ chiếu), suất chưa tới giờ thì khách chưa thể vào
  getNoShowReport(user: IJwtPayload, query: GetReportDto) {
    const { from, to, cinemaId } = this.buildFilter(user, query);

    return this.prisma.$queryRaw<object[]>`
      SELECT m.movie_id AS "movieId",
             m.title,
             sum(o.sold_count)::int AS "ticketCount",
             sum(o.sold_count - o.checked_in_count)::int AS "noShowCount",
             round(100.0 * sum(o.sold_count - o.checked_in_count) / sum(o.sold_count), 1)::float AS "noShowRate"
      FROM v_showtime_occupancy o
      JOIN movie m ON m.movie_id = o.movie_id
      WHERE o.start_time >= ${from}::timestamptz
        AND o.start_time < ${to}::timestamptz
        AND (${cinemaId}::int IS NULL OR o.cinema_id = ${cinemaId})
        AND o.start_time + interval '30 minutes' < now()
      GROUP BY m.movie_id
      HAVING sum(o.sold_count) > 0
      ORDER BY "noShowRate" DESC, "ticketCount" DESC, m.movie_id
    `;
  }

  // Thứ 1 là thứ Hai, 7 là Chủ nhật; giờ lấy theo giờ bắt đầu suất, suất 09:30 tính vào giờ 9
  getPeakHourReport(user: IJwtPayload, query: GetReportDto) {
    const { from, to, cinemaId } = this.buildFilter(user, query);

    return this.prisma.$queryRaw<object[]>`
      SELECT EXTRACT(ISODOW FROM v.start_time AT TIME ZONE 'Asia/Ho_Chi_Minh')::int AS "dayOfWeek",
             EXTRACT(HOUR FROM v.start_time AT TIME ZONE 'Asia/Ho_Chi_Minh')::int AS "hour",
             count(*)::int AS "ticketCount"
      FROM v_ticket_revenue v
      WHERE v.start_time >= ${from}::timestamptz
        AND v.start_time < ${to}::timestamptz
        AND (${cinemaId}::int IS NULL OR v.cinema_id = ${cinemaId})
      GROUP BY "dayOfWeek", "hour"
      ORDER BY "dayOfWeek", "hour"
    `;
  }

  // Chỉ tính đơn gắn khách, mức trung bình lấy trên những khách có mua trong khoảng
  getTopCustomerReport(user: IJwtPayload, query: GetReportDto) {
    const { from, to, cinemaId } = this.buildFilter(user, query);

    return this.prisma.$queryRaw<object[]>`
      WITH spend AS (
        SELECT b.customer_id,
               count(*) AS booking_count,
               sum(b.total_amount) AS total_spent
        FROM booking b
        JOIN showtime s ON s.showtime_id = b.showtime_id
        JOIN room r     ON r.room_id = s.room_id
        WHERE b.status = 'paid'
          AND b.customer_id IS NOT NULL
          AND s.start_time >= ${from}::timestamptz
          AND s.start_time < ${to}::timestamptz
          AND (${cinemaId}::int IS NULL OR r.cinema_id = ${cinemaId})
        GROUP BY b.customer_id
      )
      SELECT c.customer_id AS "customerId",
             c.full_name AS "fullName",
             c.phone,
             sp.booking_count::int AS "bookingCount",
             sp.total_spent::bigint AS "totalSpent",
             round((SELECT avg(total_spent) FROM spend))::bigint AS "averageSpent"
      FROM spend sp
      JOIN customer c ON c.customer_id = sp.customer_id
      WHERE sp.total_spent > (SELECT avg(total_spent) FROM spend)
      ORDER BY "totalSpent" DESC, c.customer_id
    `;
  }

  // Khoảng ngày theo giờ Việt Nam, quản lý luôn bị giới hạn ở rạp mình
  private buildFilter(user: IJwtPayload, query: GetReportDto) {
    const from = new Date(`${query.from}T00:00:00+07:00`);
    const to = new Date(
      new Date(`${query.to}T00:00:00+07:00`).getTime() + 24 * 60 * 60 * 1000,
    );
    const cinemaId =
      user.role === 'admin' ? (query.cinemaId ?? null) : user.cinemaId;

    return { from, to, cinemaId };
  }
}
