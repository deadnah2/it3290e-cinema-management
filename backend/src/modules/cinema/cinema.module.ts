import { Module } from '@nestjs/common';

import { PrismaModule } from '@src/prisma/prisma.module';

import { CinemaController } from './controllers/cinema.controller';
import { CinemaService } from './services/cinema.service';

@Module({
  imports: [PrismaModule],
  controllers: [CinemaController],
  providers: [CinemaService],
})
export class CinemaModule {}
