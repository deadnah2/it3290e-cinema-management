import { Module } from '@nestjs/common';

import { PrismaModule } from '@src/prisma/prisma.module';

import { VoucherController } from './controllers/voucher.controller';
import { VoucherService } from './services/voucher.service';

@Module({
  imports: [PrismaModule],
  controllers: [VoucherController],
  providers: [VoucherService],
})
export class VoucherModule {}
