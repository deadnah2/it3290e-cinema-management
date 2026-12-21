import { Injectable } from '@nestjs/common';

import {
  CBadRequestException,
  CConflictException,
  CForbiddenException,
} from '@shared/custom-http-exception';

import { IJwtPayload } from '@modules/auth/interfaces/jwt-payload.interface';

import { PrismaService } from '@src/prisma/prisma.service';

@Injectable()
export class TicketService {
  constructor(private readonly prisma: PrismaService) {}

  // Máy tự động gọi với employee = null, quầy gọi với nhân viên đang đăng nhập
  async pickupTickets(bookingCode: string, employee: IJwtPayload | null) {
    const booking = await this.prisma.booking.findUniqueOrThrow({
      where: { bookingCode },
      include: {
        showtime: {
          include: { movie: true, room: { include: { cinema: true } } },
        },
      },
    });
    if (employee && booking.showtime.room.cinemaId !== employee.cinemaId) {
      throw new CForbiddenException(
        TicketService.name,
        'Đơn của rạp khác, nhân viên rạp này không in được',
      );
    }
    if (booking.status !== 'paid') {
      throw new CBadRequestException(
        TicketService.name,
        `Đơn đang ở trạng thái ${booking.status}, không lấy vé được`,
      );
    }

    // Chỉ in vé chưa in. Hai máy cùng nhập một mã thì UPDATE sau chờ khoá dòng của UPDATE trước,
    // xong không còn vé nào printed_at NULL
    const tickets = await this.prisma.$queryRaw<unknown[]>`
      WITH printed AS (
        UPDATE ticket t
        SET printed_at = now(), printed_by = ${employee?.sub ?? null}::int
        FROM seat se, ticket_type tt
        WHERE t.booking_id = ${booking.bookingId}
          AND t.printed_at IS NULL
          AND se.seat_id = t.seat_id
          AND tt.ticket_type_id = t.ticket_type_id
        RETURNING t.ticket_code, se.seat_row, se.seat_number, tt.name, t.price
      )
      SELECT ticket_code AS "ticketCode",
             seat_row AS "seatRow",
             seat_number AS "seatNumber",
             name AS "ticketType",
             price
      FROM printed
      ORDER BY seat_row, seat_number
    `;
    if (tickets.length === 0) {
      throw new CConflictException(
        TicketService.name,
        'Vé của đơn này đã in hết, mất vé thì ra quầy để in lại',
      );
    }

    return {
      bookingCode: booking.bookingCode,
      title: booking.showtime.movie.title,
      ageRating: booking.showtime.movie.ageRating,
      cinemaName: booking.showtime.room.cinema.name,
      roomName: booking.showtime.room.name,
      startTime: booking.showtime.startTime,
      tickets,
    };
  }

  async reprintTicket(employee: IJwtPayload, ticketCode: string) {
    const ticket = await this.prisma.ticket.findUniqueOrThrow({
      where: { ticketCode },
      include: {
        seat: true,
        ticketType: true,
        booking: {
          include: {
            showtime: {
              include: { movie: true, room: { include: { cinema: true } } },
            },
          },
        },
      },
    });
    const { booking } = ticket;
    if (booking.showtime.room.cinemaId !== employee.cinemaId) {
      throw new CForbiddenException(
        TicketService.name,
        'Vé của rạp khác, nhân viên rạp này không in được',
      );
    }
    if (booking.status !== 'paid') {
      throw new CBadRequestException(
        TicketService.name,
        `Đơn đang ở trạng thái ${booking.status}, không in vé được`,
      );
    }

    // Điều kiện chưa vào cửa nằm ngay trong UPDATE, vé vừa được soát cùng lúc thì không in lại
    const { count } = await this.prisma.ticket.updateMany({
      where: { ticketId: ticket.ticketId, checkedInAt: null },
      data: { printedAt: new Date(), printedBy: employee.sub },
    });
    if (count === 0) {
      throw new CConflictException(
        TicketService.name,
        'Vé đã vào cửa, không in lại được',
      );
    }

    return {
      bookingCode: booking.bookingCode,
      title: booking.showtime.movie.title,
      ageRating: booking.showtime.movie.ageRating,
      cinemaName: booking.showtime.room.cinema.name,
      roomName: booking.showtime.room.name,
      startTime: booking.showtime.startTime,
      tickets: [
        {
          ticketCode: ticket.ticketCode,
          seatRow: ticket.seat.seatRow,
          seatNumber: ticket.seat.seatNumber,
          ticketType: ticket.ticketType.name,
          price: ticket.price,
        },
      ],
    };
  }

  // fn_check_in kiểm vé, rạp, giờ vào cửa rồi đánh dấu vé đã vào; sai thì RAISE, bộ lọc lỗi đổi sang mã HTTP
  async checkIn(employee: IJwtPayload, ticketCode: string) {
    const [result] = await this.prisma.$queryRaw<unknown[]>`
      SELECT movie_title AS "title",
             room_name AS "roomName",
             seat_label AS "seatLabel",
             ticket_type_name AS "ticketType",
             show_start AS "startTime"
      FROM fn_check_in(${ticketCode}::varchar, ${employee.sub}::int)
    `;

    return result;
  }
}
