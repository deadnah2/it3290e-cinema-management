import { Module } from '@nestjs/common';

import { PrismaModule } from '@src/prisma/prisma.module';

import { ShowtimeManageController } from './controllers/showtime-manage.controller';
import { ShowtimeController } from './controllers/showtime.controller';
import { ShowtimeService } from './services/showtime.service';

@Module({
  imports: [PrismaModule],
  controllers: [ShowtimeController, ShowtimeManageController],
  providers: [ShowtimeService],
})
export class ShowtimeModule {}
