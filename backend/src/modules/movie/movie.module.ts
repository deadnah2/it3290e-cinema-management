import { Module } from '@nestjs/common';

import { PrismaModule } from '@src/prisma/prisma.module';

import { MovieController } from './controllers/movie.controller';
import { MovieService } from './services/movie.service';

@Module({
  imports: [PrismaModule],
  controllers: [MovieController],
  providers: [MovieService],
})
export class MovieModule {}
