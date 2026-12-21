import { Module } from '@nestjs/common';

import { PrismaModule } from '@src/prisma/prisma.module';

import { MovieManageController } from './controllers/movie-manage.controller';
import { MovieController } from './controllers/movie.controller';
import { MovieService } from './services/movie.service';

@Module({
  imports: [PrismaModule],
  controllers: [MovieController, MovieManageController],
  providers: [MovieService],
})
export class MovieModule {}
