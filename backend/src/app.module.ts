import { Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { ScheduleModule } from '@nestjs/schedule';

import appConfig from '@configs/app.config';
import authConfig from '@configs/auth.config';

import { AuthModule } from '@modules/auth/auth.module';
import { BookingModule } from '@modules/booking/booking.module';
import { CatalogModule } from '@modules/catalog/catalog.module';
import { CinemaModule } from '@modules/cinema/cinema.module';
import { ManagementModule } from '@modules/management/management.module';
import { MovieModule } from '@modules/movie/movie.module';
import { ShowtimeModule } from '@modules/showtime/showtime.module';
import { TicketModule } from '@modules/ticket/ticket.module';

import { PrismaModule } from '@src/prisma/prisma.module';

@Module({
  imports: [
    ConfigModule.forRoot({ isGlobal: true, load: [appConfig, authConfig] }),
    ScheduleModule.forRoot(),
    PrismaModule,
    AuthModule,
    CatalogModule,
    CinemaModule,
    ManagementModule,
    MovieModule,
    ShowtimeModule,
    BookingModule,
    TicketModule,
  ],
})
export class AppModule {}
