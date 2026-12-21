import { Module } from '@nestjs/common';

import { PrismaModule } from '@src/prisma/prisma.module';

import { CatalogAdminController } from './catalog-admin.controller';
import { ReportsController } from './reports.controller';
import { VenueController } from './venue.controller';

@Module({
  imports: [PrismaModule],
  controllers: [CatalogAdminController, VenueController, ReportsController],
})
export class ManagementModule {}
