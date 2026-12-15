import { Controller, Get, UseInterceptors } from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';

import { TransformResponseInterceptor } from '@src/interceptors/transform-response.interceptor';

import { CatalogService } from '../services/catalog.service';

// Danh mục công khai, không cần đăng nhập
@Controller()
@ApiTags('Catalog')
@UseInterceptors(TransformResponseInterceptor)
export class CatalogController {
  constructor(private readonly catalogService: CatalogService) {}

  @Get('genres')
  @ApiOperation({ summary: 'Thể loại phim' })
  getListGenre() {
    return this.catalogService.getListGenre();
  }

  @Get('seat-types')
  @ApiOperation({ summary: 'Loại ghế kèm phụ thu' })
  getListSeatType() {
    return this.catalogService.getListSeatType();
  }

  @Get('ticket-types')
  @ApiOperation({ summary: 'Loại vé kèm mức giảm' })
  getListTicketType() {
    return this.catalogService.getListTicketType();
  }

  @Get('products')
  @ApiOperation({ summary: 'Đồ ăn, nước uống đang bán' })
  getListProduct() {
    return this.catalogService.getListProduct();
  }
}
