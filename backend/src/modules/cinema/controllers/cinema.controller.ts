import {
  Controller,
  Get,
  Param,
  ParseIntPipe,
  UseInterceptors,
} from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';

import { TransformResponseInterceptor } from '@src/interceptors/transform-response.interceptor';

import { CinemaService } from '../services/cinema.service';

// Thông tin rạp công khai, không cần đăng nhập
@Controller('cinemas')
@ApiTags('Cinema')
@UseInterceptors(TransformResponseInterceptor)
export class CinemaController {
  constructor(private readonly cinemaService: CinemaService) {}

  @Get('')
  @ApiOperation({ summary: 'Danh sách rạp' })
  getListCinema() {
    return this.cinemaService.getListCinema();
  }

  @Get(':id')
  @ApiOperation({ summary: 'Chi tiết một rạp' })
  getCinema(@Param('id', ParseIntPipe) id: number) {
    return this.cinemaService.getCinema(id);
  }
}
