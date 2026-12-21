import { Injectable, Logger } from '@nestjs/common';
import { Cron, CronExpression } from '@nestjs/schedule';

import { PrismaService } from '@src/prisma/prisma.service';

@Injectable()
export class BookingCronService {
  private readonly logger = new Logger(BookingCronService.name);

  constructor(private readonly prisma: PrismaService) {}

  // Dọn đơn chờ quá 10 phút: xoá vé để ghế trống lại, đơn chuyển cancelled
  // Lỗi trong hàm @Cron được thư viện bắt và ghi log, job phút sau vẫn chạy
  @Cron(CronExpression.EVERY_MINUTE)
  async expirePendingBookings() {
    // CALL trả về một dòng chứa tham số OUT, tên cột là tên tham số
    const [{ expired_count: expiredCount }] = await this.prisma.$queryRaw<
      { expired_count: number }[]
    >`CALL sp_expire_pending_bookings(NULL)`;

    if (expiredCount > 0) {
      this.logger.log(`Đã huỷ ${expiredCount} đơn quá hạn giữ ghế`);
    }
  }
}
