import { Module } from '@nestjs/common';

import { PrismaModule } from '@src/prisma/prisma.module';

import { CatalogManageController } from './controllers/catalog-manage.controller';
import { CatalogController } from './controllers/catalog.controller';
import { ProductController } from './controllers/product.controller';
import { CatalogService } from './services/catalog.service';

@Module({
  imports: [PrismaModule],
  controllers: [CatalogController, CatalogManageController, ProductController],
  providers: [CatalogService],
})
export class CatalogModule {}
