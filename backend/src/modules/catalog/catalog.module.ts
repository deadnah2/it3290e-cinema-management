import { Module } from '@nestjs/common';

import { PrismaModule } from '@src/prisma/prisma.module';

import { CatalogController } from './controllers/catalog.controller';
import { ProductController } from './controllers/product.controller';
import { CatalogService } from './services/catalog.service';

@Module({
  imports: [PrismaModule],
  controllers: [CatalogController, ProductController],
  providers: [CatalogService],
})
export class CatalogModule {}
