import { Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { ScheduleModule } from '@nestjs/schedule';

import appConfig from '@configs/app.config';
import authConfig from '@configs/auth.config';

import { AuthModule } from '@modules/auth/auth.module';
import { BookingModule } from '@modules/booking/booking.module';
import { CatalogModule } from '@modules/catalog/catalog.module';
import { CinemaModule } from '@modules/cinema/cinema.module';
import { EmployeeModule } from '@modules/employee/employee.module';
import { MovieModule } from '@modules/movie/movie.module';
import { ReportModule } from '@modules/report/report.module';
import { RoomModule } from '@modules/room/room.module';
import { ShowtimeModule } from '@modules/showtime/showtime.module';
import { TicketModule } from '@modules/ticket/ticket.module';
import { VoucherModule } from '@modules/voucher/voucher.module';

import { PrismaModule } from '@src/prisma/prisma.module';

@Module({
  imports: [
    ConfigModule.forRoot({ isGlobal: true, load: [appConfig, authConfig] }),
    ScheduleModule.forRoot(),
    PrismaModule,
    AuthModule,
    CatalogModule,
    CinemaModule,
    RoomModule,
    EmployeeModule,
    MovieModule,
    ShowtimeModule,
    BookingModule,
    TicketModule,
    VoucherModule,
    ReportModule,
  ],
})
export class AppModule {}
