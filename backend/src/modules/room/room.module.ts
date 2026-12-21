import { Module } from '@nestjs/common';

import { PrismaModule } from '@src/prisma/prisma.module';

import { RoomController } from './controllers/room.controller';
import { RoomService } from './services/room.service';

@Module({
  imports: [PrismaModule],
  controllers: [RoomController],
  providers: [RoomService],
})
export class RoomModule {}
