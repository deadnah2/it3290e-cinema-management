import { Injectable, Logger } from '@nestjs/common';
import { Cron, CronExpression } from '@nestjs/schedule';

import { PrismaService } from '@src/prisma/prisma.service';

@Injectable()
export class BookingCronService {
  private readonly logger = new Logger(BookingCronService.name);

  constructor(private readonly prisma: PrismaService) {}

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
