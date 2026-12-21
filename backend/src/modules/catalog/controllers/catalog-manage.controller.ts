import {
  Body,
  Controller,
  Delete,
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

import { CreateGenreDto } from '../dto/create-genre.dto';
import { CreateSeatTypeDto } from '../dto/create-seat-type.dto';
import { CreateTicketTypeDto } from '../dto/create-ticket-type.dto';
import { UpdateSeatTypeDto } from '../dto/update-seat-type.dto';
import { UpdateTicketTypeDto } from '../dto/update-ticket-type.dto';
import { CatalogService } from '../services/catalog.service';

// Admin quản lý thể loại, loại vé, loại ghế; danh sách công khai nằm ở CatalogController
@Controller()
@ApiTags('Catalog')
@ApiBearerAuth()
@JwtAuth()
@Roles('admin')
@UseInterceptors(TransformResponseInterceptor)
export class CatalogManageController {
  constructor(private readonly catalogService: CatalogService) {}

  @Post('genres')
  @ApiOperation({ summary: 'Thêm thể loại' })
  createGenre(@Body() body: CreateGenreDto) {
    return this.catalogService.createGenre(body);
  }

  @Patch('genres/:id')
  @ApiOperation({ summary: 'Đổi tên thể loại' })
  updateGenre(
    @Param('id', ParseIntPipe) id: number,
    @Body() body: CreateGenreDto,
  ) {
    return this.catalogService.updateGenre(id, body);
  }

  @Delete('genres/:id')
  @ApiOperation({ summary: 'Xoá thể loại chưa gắn với phim nào' })
  deleteGenre(@Param('id', ParseIntPipe) id: number) {
    return this.catalogService.deleteGenre(id);
  }

  @Post('ticket-types')
  @ApiOperation({ summary: 'Thêm loại vé' })
  createTicketType(@Body() body: CreateTicketTypeDto) {
    return this.catalogService.createTicketType(body);
  }

  @Patch('ticket-types/:id')
  @ApiOperation({ summary: 'Sửa loại vé, mức giảm mới chỉ áp cho vé bán sau' })
  updateTicketType(
    @Param('id', ParseIntPipe) id: number,
    @Body() body: UpdateTicketTypeDto,
  ) {
    return this.catalogService.updateTicketType(id, body);
  }

  @Delete('ticket-types/:id')
  @ApiOperation({ summary: 'Xoá loại vé chưa bán vé nào' })
  deleteTicketType(@Param('id', ParseIntPipe) id: number) {
    return this.catalogService.deleteTicketType(id);
  }

  @Post('seat-types')
  @ApiOperation({ summary: 'Thêm loại ghế' })
  createSeatType(@Body() body: CreateSeatTypeDto) {
    return this.catalogService.createSeatType(body);
  }

  @Patch('seat-types/:id')
  @ApiOperation({
    summary: 'Sửa loại ghế; đã có ghế dùng thì không đổi ghế đơn, ghế đôi',
  })
  updateSeatType(
    @Param('id', ParseIntPipe) id: number,
    @Body() body: UpdateSeatTypeDto,
  ) {
    return this.catalogService.updateSeatType(id, body);
  }

  @Delete('seat-types/:id')
  @ApiOperation({ summary: 'Xoá loại ghế chưa ghế nào dùng' })
  deleteSeatType(@Param('id', ParseIntPipe) id: number) {
    return this.catalogService.deleteSeatType(id);
  }
}
