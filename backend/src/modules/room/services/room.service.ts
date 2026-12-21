import { Injectable } from '@nestjs/common';

import {
  CBadRequestException,
  CConflictException,
  CForbiddenException,
} from '@shared/custom-http-exception';

import { IJwtPayload } from '@modules/auth/interfaces/jwt-payload.interface';

import { PrismaService } from '@src/prisma/prisma.service';

import { CreateRoomDto } from '../dto/create-room.dto';
import { GetManageRoomsDto } from '../dto/get-manage-rooms.dto';
import { UpdateRoomDto } from '../dto/update-room.dto';
import { UpdateSeatDto } from '../dto/update-seat.dto';

@Injectable()
export class RoomService {
  constructor(private readonly prisma: PrismaService) {}

  // Quản lý luôn xem rạp mình, admin xem mọi rạp hoặc lọc theo cinemaId
  getListManageRoom(user: IJwtPayload, query: GetManageRoomsDto) {
    return this.queryRooms({
      roomId: null,
      cinemaId:
        user.role === 'admin' ? (query.cinemaId ?? null) : user.cinemaId,
    });
  }

  // Ghế đôi chỉ làm được theo cặp nên sơ đồ ban đầu dùng một loại ghế đơn, đổi từng ghế sau bằng PATCH /seats/:id
  async createRoom(user: IJwtPayload, dto: CreateRoomDto) {
    const cinemaId = user.role === 'admin' ? dto.cinemaId : user.cinemaId;
    if (!cinemaId) {
      throw new CBadRequestException(
        RoomService.name,
        'Admin phải gửi cinemaId',
      );
    }
    await this.prisma.cinema.findUniqueOrThrow({ where: { cinemaId } });
    const seatType = await this.prisma.seatType.findUnique({
      where: { seatTypeId: dto.seatTypeId },
    });
    if (!seatType || seatType.isCouple) {
      throw new CBadRequestException(
        RoomService.name,
        'seatTypeId phải là một loại ghế đơn có sẵn',
      );
    }
    await this.checkNameFree(cinemaId, dto.name);

    // room_type ghi bằng SQL để nhận 2D, 3D, IMAX; hàng đặt tên A, B, C, mỗi hàng đánh số ghế từ 1
    const roomId = await this.prisma.$transaction(async (tx) => {
      const [{ roomId }] = await tx.$queryRaw<{ roomId: number }[]>`
        INSERT INTO room (cinema_id, name, room_type)
        VALUES (${cinemaId}::int, ${dto.name}, ${dto.roomType}::screen_format)
        RETURNING room_id AS "roomId"
      `;
      await tx.seat.createMany({
        data: Array.from({ length: dto.rows * dto.columns }, (_, index) => ({
          roomId,
          seatTypeId: dto.seatTypeId,
          seatRow: String.fromCharCode(65 + Math.floor(index / dto.columns)),
          seatNumber: (index % dto.columns) + 1,
        })),
      });
      return roomId;
    });

    return this.getRoom(roomId);
  }

  // Hạ loại phòng mà còn suất sắp chiếu định dạng cao hơn thì các suất đó không chiếu được nữa
  async updateRoom(user: IJwtPayload, roomId: number, dto: UpdateRoomDto) {
    const room = await this.prisma.room.findUniqueOrThrow({
      where: { roomId },
    });
    this.checkCinemaScope(user, room.cinemaId);
    if (dto.name && dto.name !== room.name) {
      await this.checkNameFree(room.cinemaId, dto.name);
    }
    if (dto.roomType) {
      const [{ count }] = await this.prisma.$queryRaw<{ count: number }[]>`
        SELECT count(*)::int AS count
        FROM showtime
        WHERE room_id = ${roomId}
          AND status = 'scheduled'
          AND end_time > now()
          AND format > ${dto.roomType}::screen_format
      `;
      if (count > 0) {
        throw new CConflictException(
          RoomService.name,
          `Phòng còn ${count} suất sắp chiếu định dạng cao hơn ${dto.roomType}, không hạ loại phòng được`,
        );
      }
    }

    // Trường không gửi thì COALESCE giữ giá trị cũ
    await this.prisma.$executeRaw`
      UPDATE room
      SET name = COALESCE(${dto.name ?? null}::text, name),
          room_type = COALESCE(${dto.roomType ?? null}::screen_format, room_type)
      WHERE room_id = ${roomId}
    `;

    return this.getRoom(roomId);
  }

  // Ghế đôi là cặp ghế số lẻ n và n + 1 cùng hàng, nên ghế đang hoặc sắp là ghế đôi thì sửa cả cặp
  async updateSeat(user: IJwtPayload, seatId: number, dto: UpdateSeatDto) {
    const seat = await this.prisma.seat.findUniqueOrThrow({
      where: { seatId },
      include: { room: true, seatType: true },
    });
    this.checkCinemaScope(user, seat.room.cinemaId);
    const seatType =
      dto.seatTypeId === undefined
        ? seat.seatType
        : await this.prisma.seatType.findUnique({
            where: { seatTypeId: dto.seatTypeId },
          });
    if (!seatType) {
      throw new CBadRequestException(
        RoomService.name,
        `Không có loại ghế ${dto.seatTypeId}`,
      );
    }

    const seatIds = [seatId];
    if (seat.seatType.isCouple || seatType.isCouple) {
      const partnerNumber =
        seat.seatNumber % 2 === 1 ? seat.seatNumber + 1 : seat.seatNumber - 1;
      const partner = await this.prisma.seat.findFirst({
        where: {
          roomId: seat.roomId,
          seatRow: seat.seatRow,
          seatNumber: partnerNumber,
        },
      });
      if (!partner) {
        throw new CBadRequestException(
          RoomService.name,
          `Ghế ${seat.seatRow}${seat.seatNumber} không có ghế cặp ${seat.seatRow}${partnerNumber}, không làm ghế đôi được`,
        );
      }
      seatIds.push(partner.seatId);
    }

    // Vé đã giữ, đã bán tính theo ghế lúc mua, nên ghế còn vé của suất chưa chiếu xong thì chưa sửa
    const ticketCount = await this.prisma.ticket.count({
      where: {
        seatId: { in: seatIds },
        booking: {
          showtime: { status: 'scheduled', endTime: { gt: new Date() } },
        },
      },
    });
    if (ticketCount > 0) {
      throw new CConflictException(
        RoomService.name,
        `Ghế còn ${ticketCount} vé của suất chưa chiếu xong, sửa sau khi các suất đó kết thúc`,
      );
    }

    await this.prisma.seat.updateMany({
      where: { seatId: { in: seatIds } },
      data: { seatTypeId: dto.seatTypeId, isActive: dto.isActive },
    });

    return this.prisma.seat.findMany({
      where: { seatId: { in: seatIds } },
      select: {
        seatId: true,
        seatRow: true,
        seatNumber: true,
        seatTypeId: true,
        isActive: true,
      },
      orderBy: { seatNumber: 'asc' },
    });
  }

  private async getRoom(roomId: number) {
    const [room] = await this.queryRooms({ roomId, cinemaId: null });

    return room;
  }

  // room_type đọc bằng SQL để ra 2D, 3D, IMAX; ghế gom thành mảng theo hàng rồi số ghế
  private queryRooms(filter: {
    roomId: number | null;
    cinemaId: number | null;
  }) {
    return this.prisma.$queryRaw<object[]>`
      SELECT r.room_id AS "roomId",
             r.cinema_id AS "cinemaId",
             r.name,
             r.room_type AS "roomType",
             COALESCE(
               json_agg(
                 json_build_object(
                   'seatId', s.seat_id,
                   'seatRow', s.seat_row,
                   'seatNumber', s.seat_number,
                   'seatTypeId', s.seat_type_id,
                   'isActive', s.is_active
                 )
                 ORDER BY s.seat_row, s.seat_number
               ) FILTER (WHERE s.seat_id IS NOT NULL),
               '[]'
             ) AS seats
      FROM room r
      LEFT JOIN seat s ON s.room_id = r.room_id
      WHERE (${filter.roomId}::int IS NULL OR r.room_id = ${filter.roomId})
        AND (${filter.cinemaId}::int IS NULL OR r.cinema_id = ${filter.cinemaId})
      GROUP BY r.room_id
      ORDER BY r.room_id
    `;
  }

  private checkCinemaScope(user: IJwtPayload, cinemaId: number) {
    if (user.role !== 'admin' && cinemaId !== user.cinemaId) {
      throw new CForbiddenException(
        RoomService.name,
        'Phòng của rạp khác, quản lý rạp này không sửa được',
      );
    }
  }

  // Tên phòng không trùng trong một rạp; báo trước để câu báo dễ đọc hơn lỗi UNIQUE của DB
  private async checkNameFree(cinemaId: number, name: string) {
    const room = await this.prisma.room.findFirst({
      where: { cinemaId, name },
    });
    if (room) {
      throw new CConflictException(RoomService.name, `Rạp đã có phòng ${name}`);
    }
  }
}
