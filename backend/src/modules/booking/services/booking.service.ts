import { Injectable, Logger } from '@nestjs/common';

import { PaymentMethod, Prisma } from '@prisma/client';
import { randomInt } from 'crypto';

import {
  CBadRequestException,
  CConflictException,
  CForbiddenException,
} from '@shared/custom-http-exception';

import { IJwtPayload } from '@modules/auth/interfaces/jwt-payload.interface';

import { PrismaService } from '@src/prisma/prisma.service';

import { CreateBookingDto } from '../dto/create-booking.dto';
import { GetQuoteDto } from '../dto/get-quote.dto';
import { PayBookingDto } from '../dto/pay-booking.dto';

// Bỏ các ký tự dễ nhầm 0/O, 1/I, giống mã trong dữ liệu mẫu
const CODE_CHARS = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
const makeCode = (length: number) =>
  Array.from({ length }, () => CODE_CHARS[randomInt(CODE_CHARS.length)]).join(
    '',
  );

// Khách trả online bằng thẻ hoặc ví, quầy nhận tiền mặt hoặc thẻ
const ONLINE_METHODS: PaymentMethod[] = ['card', 'e_wallet'];
const COUNTER_METHODS: PaymentMethod[] = ['cash', 'card'];

@Injectable()
export class BookingService {
  private readonly logger = new Logger(BookingService.name);

  constructor(private readonly prisma: PrismaService) {}

  async createBooking(user: IJwtPayload, dto: CreateBookingDto) {
    const products = dto.products ?? [];
    const seatIds = dto.seats.map((item) => item.seatId);
    const productIds = products.map((item) => item.productId);
    if (new Set(seatIds).size !== seatIds.length) {
      throw new CBadRequestException(
        BookingService.name,
        'Một ghế bị chọn hai lần',
      );
    }
    if (new Set(productIds).size !== productIds.length) {
      throw new CBadRequestException(
        BookingService.name,
        'Một món bị chọn hai lần',
      );
    }

    // Không có suất thì findUniqueOrThrow ném lỗi, bộ lọc lỗi trả 404
    const showtime = await this.prisma.showtime.findUniqueOrThrow({
      where: { showtimeId: dto.showtimeId },
      include: { room: true },
    });

    // Khách tự đặt online; nhân viên chỉ bán ở rạp mình, khách thành viên đọc SĐT để được cộng điểm
    let customerId: number | null = user.sub;
    let employeeId: number | null = null;
    if (user.role !== 'customer') {
      if (showtime.room.cinemaId !== user.cinemaId) {
        throw new CForbiddenException(
          BookingService.name,
          'Suất của rạp khác, nhân viên rạp này không bán được',
        );
      }
      customerId = null;
      employeeId = user.sub;
      if (dto.customerPhone) {
        const customer = await this.prisma.customer.findUnique({
          where: { phone: dto.customerPhone },
        });
        if (!customer) {
          throw new CBadRequestException(
            BookingService.name,
            `Không có thành viên có SĐT ${dto.customerPhone}`,
          );
        }
        customerId = customer.customerId;
      }
    }

    // Ghế phải thuộc phòng chiếu của suất, kèm loại ghế để biết phụ thu
    const seats = await this.prisma.seat.findMany({
      where: { seatId: { in: seatIds }, roomId: showtime.roomId },
      include: { seatType: true },
    });
    if (seats.length !== seatIds.length) {
      throw new CBadRequestException(
        BookingService.name,
        'Có ghế không thuộc phòng chiếu của suất này',
      );
    }

    // Ghế đôi phải chọn cả cặp, ghế số lẻ n đi cùng ghế n + 1 cùng hàng
    for (const seat of seats.filter((item) => item.seatType.isCouple)) {
      const partner =
        seat.seatNumber % 2 === 1 ? seat.seatNumber + 1 : seat.seatNumber - 1;
      const hasPartner = seats.some(
        (item) => item.seatRow === seat.seatRow && item.seatNumber === partner,
      );
      if (!hasPartner) {
        throw new CBadRequestException(
          BookingService.name,
          `Ghế đôi ${seat.seatRow}${seat.seatNumber} phải chọn cùng ghế ${seat.seatRow}${partner}`,
        );
      }
    }

    const ticketTypes = await this.prisma.ticketType.findMany({
      where: {
        ticketTypeId: { in: dto.seats.map((item) => item.ticketTypeId) },
      },
    });
    const activeProducts = await this.prisma.product.findMany({
      where: { productId: { in: productIds }, isActive: true },
    });
    if (activeProducts.length !== productIds.length) {
      throw new CBadRequestException(
        BookingService.name,
        'Có món không tồn tại hoặc đã ngừng bán',
      );
    }

    // Giá vé = giá gốc của suất + phụ thu ghế - giảm theo loại vé, không dưới 0
    const tickets = dto.seats.map((item) => {
      const seat = seats.find((row) => row.seatId === item.seatId)!;
      const ticketType = ticketTypes.find(
        (row) => row.ticketTypeId === item.ticketTypeId,
      );
      if (!ticketType) {
        throw new CBadRequestException(
          BookingService.name,
          `Không có loại vé ${item.ticketTypeId}`,
        );
      }

      return {
        ticketCode: makeCode(10),
        seatId: item.seatId,
        ticketTypeId: item.ticketTypeId,
        price: Math.max(
          showtime.basePrice + seat.seatType.surcharge - ticketType.discount,
          0,
        ),
      };
    });
    const bookingProducts = products.map((item) => ({
      productId: item.productId,
      quantity: item.quantity,
      unitPrice: activeProducts.find((row) => row.productId === item.productId)!
        .price,
    }));

    try {
      const booking = await this.prisma.$transaction(async (tx) => {
        // Dọn đơn chờ quá hạn trước, ghế mà sơ đồ báo trống thì giữ được ngay
        await tx.$executeRaw`CALL sp_expire_pending_bookings(NULL)`;

        return tx.booking.create({
          data: {
            bookingCode: makeCode(8),
            showtimeId: showtime.showtimeId,
            customerId,
            employeeId,
            tickets: { createMany: { data: tickets } },
            bookingProducts: { createMany: { data: bookingProducts } },
          },
          select: {
            bookingId: true,
            bookingCode: true,
            status: true,
            createdAt: true,
            tickets: {
              select: { seatId: true, ticketTypeId: true, price: true },
            },
            bookingProducts: {
              select: { productId: true, quantity: true, unitPrice: true },
            },
          },
        });
      });

      const subtotal =
        tickets.reduce((sum, item) => sum + item.price, 0) +
        bookingProducts.reduce(
          (sum, item) => sum + item.quantity * item.unitPrice,
          0,
        );

      return {
        ...booking,
        subtotal,
        holdExpiresAt: await this.getHoldExpiresAt(booking.createdAt),
      };
    } catch (error) {
      // this.logger Ghế vừa bị người khác giữ thì UNIQUE (showtime_id, seat_id) báo trùng
      if (
        error instanceof Prisma.PrismaClientKnownRequestError &&
        error.code === 'P2002'
      ) {
        throw new CConflictException(
          BookingService.name,
          'Ghế vừa có người đặt, vui lòng chọn ghế khác',
        );
      }
      throw error;
    }
  }

  async getQuote(user: IJwtPayload, bookingId: number, query: GetQuoteDto) {
    await this.prisma.booking.findFirstOrThrow({
      where: this.buildOwnBookingWhere(user, bookingId),
    });

    // fn_quote_booking chỉ tính, không ghi gì; sai mã hay sai điểm thì RAISE, bộ lọc lỗi trả 400
    const [quote] = await this.prisma.$queryRaw<unknown[]>`
      SELECT ticket_amount AS "ticketAmount",
             product_amount AS "productAmount",
             voucher_id AS "voucherId",
             discount_amount AS "discountAmount",
             points_used AS "pointsUsed",
             total_amount AS "totalAmount",
             points_earned AS "pointsEarned"
      FROM fn_quote_booking(
        ${bookingId}::int,
        ${query.voucherCode ?? null}::varchar,
        ${query.points ?? 0}::int
      )
    `;

    return quote;
  }

  async payBooking(user: IJwtPayload, bookingId: number, dto: PayBookingDto) {
    const isCustomer = user.role === 'customer';
    if (!(isCustomer ? ONLINE_METHODS : COUNTER_METHODS).includes(dto.method)) {
      throw new CBadRequestException(
        BookingService.name,
        isCustomer
          ? 'Thanh toán online chỉ dùng thẻ hoặc ví'
          : 'Tại quầy chỉ nhận tiền mặt hoặc thẻ',
      );
    }

    await this.prisma.booking.findFirstOrThrow({
      where: this.buildOwnBookingWhere(user, bookingId),
    });

    // Thẻ và ví là giả lập, mã giao dịch do server sinh giống dữ liệu mẫu; tiền mặt không có mã
    await this.prisma.$executeRaw`
      CALL sp_pay_booking(
        ${bookingId}::int,
        ${dto.method}::payment_method,
        ${dto.voucherCode ?? null}::varchar,
        ${dto.points ?? 0}::int,
        ${dto.method === 'cash' ? null : `TX${makeCode(12)}`}::varchar
      )
    `;

    return this.prisma.booking.findUniqueOrThrow({
      where: { bookingId },
      select: {
        bookingId: true,
        bookingCode: true,
        status: true,
        discountAmount: true,
        pointsUsed: true,
        pointsEarned: true,
        totalAmount: true,
      },
    });
  }

  // Khách hoặc nhân viên bỏ đơn đang chờ để chọn lại ghế, khỏi chờ hết hạn giữ ghế
  async cancelBooking(user: IJwtPayload, bookingId: number) {
    const { bookingCode } = await this.prisma.booking.findFirstOrThrow({
      where: this.buildOwnBookingWhere(user, bookingId),
      select: { bookingCode: true },
    });

    await this.prisma.$transaction(async (tx) => {
      // UPDATE có điều kiện tự khoá dòng: bấm thanh toán cùng lúc thì lệnh sau chờ lệnh trước
      const { count } = await tx.booking.updateMany({
        where: { bookingId, status: 'pending' },
        data: { status: 'cancelled' },
      });
      if (count === 0) {
        throw new CConflictException(
          BookingService.name,
          'Đơn không còn chờ thanh toán',
        );
      }

      // Xoá vé để ghế trống lại, giống job dọn đơn
      await tx.ticket.deleteMany({ where: { bookingId } });
    });

    return { bookingId, bookingCode, status: 'cancelled' };
  }

  async getListMyBooking(customerId: number) {
    // JOIN ticket nên đơn hết hạn chưa trả (job đã xoá vé) tự rơi ra
    return this.prisma.$queryRaw`
      SELECT b.booking_code AS "bookingCode",
             b.status,
             b.created_at AS "createdAt",
             b.total_amount AS "totalAmount",
             s.start_time AS "startTime",
             m.title,
             m.poster_url AS "posterUrl",
             c.name AS "cinemaName",
             r.name AS "roomName",
             count(*)::int AS "ticketCount",
             count(t.checked_in_at)::int AS "checkedInCount"
      FROM booking b
      JOIN showtime s ON s.showtime_id = b.showtime_id
      JOIN movie m ON m.movie_id = s.movie_id
      JOIN room r ON r.room_id = s.room_id
      JOIN cinema c ON c.cinema_id = r.cinema_id
      JOIN ticket t ON t.booking_id = b.booking_id
      WHERE b.customer_id = ${customerId}
        AND b.status IN ('paid', 'cancelled')
      GROUP BY b.booking_id, s.showtime_id, m.movie_id, r.room_id, c.cinema_id
      ORDER BY b.created_at DESC
    `;
  }

  // Đơn đang chờ thanh toán thì kèm hạn giữ ghế, để web đếm ngược hoặc mở lại màn thanh toán
  async getMyBooking(customerId: number, bookingCode: string) {
    const booking = await this.prisma.booking.findFirstOrThrow({
      where: { bookingCode, customerId },
      select: {
        bookingCode: true,
        status: true,
        createdAt: true,
        discountAmount: true,
        pointsUsed: true,
        pointsEarned: true,
        totalAmount: true,
        voucher: { select: { code: true } },
        showtime: {
          select: {
            status: true,
            startTime: true,
            endTime: true,
            movie: {
              select: { title: true, posterUrl: true, ageRating: true },
            },
            room: {
              select: {
                name: true,
                cinema: { select: { name: true, address: true } },
              },
            },
          },
        },
        tickets: {
          select: {
            ticketCode: true,
            price: true,
            checkedInAt: true,
            seat: { select: { seatRow: true, seatNumber: true } },
            ticketType: { select: { name: true } },
          },
          orderBy: [
            { seat: { seatRow: 'asc' } },
            { seat: { seatNumber: 'asc' } },
          ],
        },
        bookingProducts: {
          select: {
            quantity: true,
            unitPrice: true,
            product: { select: { name: true } },
          },
        },
        payments: {
          select: {
            amount: true,
            method: true,
            status: true,
            paidAt: true,
            refundedAt: true,
          },
        },
      },
    });
    if (booking.status !== 'pending') {
      return booking;
    }

    return {
      ...booking,
      holdExpiresAt: await this.getHoldExpiresAt(booking.createdAt),
    };
  }

  // Khách chỉ đơn online của mình
  // Nhân viên chỉ đơn bán ở quầy của rạp mình, không đụng đơn online vì sẽ tiêu điểm của khách
  private buildOwnBookingWhere(
    user: IJwtPayload,
    bookingId: number,
  ): Prisma.BookingWhereInput {
    if (user.role === 'customer') {
      return { bookingId, customerId: user.sub, employeeId: null };
    }
    return {
      bookingId,
      employeeId: { not: null },
      showtime: { room: { cinemaId: user.cinemaId! } }, //EXISTS
    };
  }

  // Hạn giữ ghế lấy cùng số phút với job dọn đơn
  private async getHoldExpiresAt(createdAt: Date) {
    const [{ minutes }] = await this.prisma.$queryRaw<{ minutes: number }[]>`
      SELECT fn_booking_hold_minutes() AS minutes
    `;

    return new Date(createdAt.getTime() + minutes * 60 * 1000);
  }
}
