import { Module } from '@nestjs/common';

import { PrismaModule } from '@src/prisma/prisma.module';

import { CinemaManageController } from './controllers/cinema-manage.controller';
import { CinemaController } from './controllers/cinema.controller';
import { CinemaService } from './services/cinema.service';

@Module({
  imports: [PrismaModule],
  controllers: [CinemaController, CinemaManageController],
  providers: [CinemaService],
})
export class CinemaModule {}
