import { Injectable } from '@nestjs/common';

import { CConflictException } from '@shared/custom-http-exception';

import { PrismaService } from '@src/prisma/prisma.service';

import { CreateVoucherDto } from '../dto/create-voucher.dto';
import { UpdateVoucherDto } from '../dto/update-voucher.dto';

@Injectable()
export class VoucherService {
  constructor(private readonly prisma: PrismaService) {}

  // Lượt đã dùng đếm đơn đã thanh toán, giống fn_quote_booking
  // Điều kiện status nằm trong ON chứ không ở WHERE, để mã chưa ai dùng vẫn có dòng với usedCount = 0
  getListVoucher() {
    return this.prisma.$queryRaw`
      SELECT v.voucher_id AS "voucherId",
             v.code,
             v.description,
             v.discount_type AS "discountType",
             v.discount_value AS "discountValue",
             v.min_order_amount AS "minOrderAmount",
             v.start_date AS "startDate",
             v.end_date AS "endDate",
             v.usage_limit AS "usageLimit",
             count(b.booking_id)::int AS "usedCount"
      FROM voucher v
      LEFT JOIN booking b ON b.voucher_id = v.voucher_id AND b.status = 'paid'
      GROUP BY v.voucher_id
      ORDER BY v.voucher_id
    `;
  }

  createVoucher(dto: CreateVoucherDto) {
    return this.prisma.voucher.create({ data: dto });
  }

  // Đơn cũ đã lưu số tiền giảm lúc thanh toán, sửa mã không làm đổi đơn cũ
  updateVoucher(voucherId: number, dto: UpdateVoucherDto) {
    return this.prisma.voucher.update({ where: { voucherId }, data: dto });
  }

  // Đơn đã dùng mã giữ voucher_id để xem lại chi tiết và đếm lượt, nên chỉ xoá mã chưa đơn nào dùng
  async deleteVoucher(voucherId: number) {
    await this.prisma.voucher.findUniqueOrThrow({ where: { voucherId } });
    const bookingCount = await this.prisma.booking.count({
      where: { voucherId },
    });
    if (bookingCount > 0) {
      throw new CConflictException(
        VoucherService.name,
        `Mã đã dùng ở ${bookingCount} đơn, không xoá được. Muốn dừng mã thì sửa ngày kết thúc`,
      );
    }

    await this.prisma.voucher.delete({ where: { voucherId } });
  }
}
