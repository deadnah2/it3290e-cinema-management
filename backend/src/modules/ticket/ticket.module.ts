import { Module } from '@nestjs/common';

import { PrismaModule } from '@src/prisma/prisma.module';

import { TicketController } from './controllers/ticket.controller';
import { TicketService } from './services/ticket.service';

@Module({
  imports: [PrismaModule],
  controllers: [TicketController],
  providers: [TicketService],
})
export class TicketModule {}
