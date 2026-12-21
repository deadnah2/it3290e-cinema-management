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

import { CreateCinemaDto } from '../dto/create-cinema.dto';
import { UpdateCinemaDto } from '../dto/update-cinema.dto';
import { CinemaService } from '../services/cinema.service';

// Admin thêm, sửa, xoá rạp; xem công khai ở CinemaController
@Controller('cinemas')
@ApiTags('Cinema')
@ApiBearerAuth()
@JwtAuth()
@Roles('admin')
@UseInterceptors(TransformResponseInterceptor)
export class CinemaManageController {
  constructor(private readonly cinemaService: CinemaService) {}

  @Post('')
  @ApiOperation({ summary: 'Thêm rạp, phòng thêm sau bằng POST /rooms' })
  createCinema(@Body() body: CreateCinemaDto) {
    return this.cinemaService.createCinema(body);
  }

  @Patch(':id')
  @ApiOperation({ summary: 'Sửa thông tin rạp' })
  updateCinema(
    @Param('id', ParseIntPipe) id: number,
    @Body() body: UpdateCinemaDto,
  ) {
    return this.cinemaService.updateCinema(id, body);
  }

  @Delete(':id')
  @ApiOperation({ summary: 'Xoá rạp chưa có phòng và nhân viên' })
  deleteCinema(@Param('id', ParseIntPipe) id: number) {
    return this.cinemaService.deleteCinema(id);
  }
}
