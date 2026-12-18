import { Module } from '@nestjs/common';

import { PrismaModule } from '@src/prisma/prisma.module';

import { BookingController } from './controllers/booking.controller';
import { BookingService } from './services/booking.service';

@Module({
  imports: [PrismaModule],
  controllers: [BookingController],
  providers: [BookingService],
})
export class BookingModule {}
