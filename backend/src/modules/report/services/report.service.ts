import { Injectable } from '@nestjs/common';

import { IJwtPayload } from '@modules/auth/interfaces/jwt-payload.interface';

import { PrismaService } from '@src/prisma/prisma.service';

import { GetReportDto } from '../dto/get-report.dto';
import { GetRevenueReportDto } from '../dto/get-revenue-report.dto';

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
