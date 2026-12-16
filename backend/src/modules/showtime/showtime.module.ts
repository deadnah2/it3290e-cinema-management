import { Module } from '@nestjs/common';

import { PrismaModule } from '@src/prisma/prisma.module';

import { ShowtimeController } from './controllers/showtime.controller';
import { ShowtimeService } from './services/showtime.service';

@Module({
  imports: [PrismaModule],
  controllers: [ShowtimeController],
  providers: [ShowtimeService],
})
export class ShowtimeModule {}
