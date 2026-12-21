import { Module } from '@nestjs/common';

import { PrismaModule } from '@src/prisma/prisma.module';

import { BookingController } from './controllers/booking.controller';
import { MyBookingController } from './controllers/my-booking.controller';
import { BookingCronService } from './services/booking-cron.service';
import { BookingService } from './services/booking.service';

@Module({
  imports: [PrismaModule],
  controllers: [BookingController, MyBookingController],
  providers: [BookingService, BookingCronService],
})
export class BookingModule {}
