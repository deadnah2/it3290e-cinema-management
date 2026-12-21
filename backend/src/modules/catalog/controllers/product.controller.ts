import {
  Body,
  Controller,
  Get,
  Param,
  ParseIntPipe,
  Patch,
  Post,
  UseInterceptors,
} from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';

import { JwtAuth } from '@src/decorators/jwt-auth.decorator';
import { Roles } from '@src/decorators/roles.decorator';
import { TransformResponseInterceptor } from '@src/interceptors/transform-response.interceptor';

import { CreateProductDto } from '../dto/create-product.dto';
import { UpdateProductDto } from '../dto/update-product.dto';
import { CatalogService } from '../services/catalog.service';

// Admin quản lý đồ ăn; danh sách công khai GET /products nằm ở CatalogController
// Đường dẫn khác tiền tố (manage, products) nên controller không đặt tiền tố chung
@Controller()
@ApiTags('Catalog')
@ApiBearerAuth()
@JwtAuth()
@Roles('admin')
@UseInterceptors(TransformResponseInterceptor)
export class ProductController {
  constructor(private readonly catalogService: CatalogService) {}

  @Get('manage/products')
  @ApiOperation({ summary: 'Mọi món kể cả đã ngừng bán, để bật bán lại' })
  getListManageProduct() {
    return this.catalogService.getListManageProduct();
  }

  @Post('products')
  @ApiOperation({ summary: 'Thêm món' })
  createProduct(@Body() body: CreateProductDto) {
    return this.catalogService.createProduct(body);
  }

  @Patch('products/:id')
  @ApiOperation({ summary: 'Sửa món, ngừng bán bằng isActive = false' })
  updateProduct(
    @Param('id', ParseIntPipe) id: number,
    @Body() body: UpdateProductDto,
  ) {
    return this.catalogService.updateProduct(id, body);
  }
}
