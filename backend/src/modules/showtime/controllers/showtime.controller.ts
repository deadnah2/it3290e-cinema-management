import { Controller, Get, Query, UseInterceptors } from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';

import { TransformResponseInterceptor } from '@src/interceptors/transform-response.interceptor';

import { GetShowtimesDto } from '../dto/get-showtimes.dto';
import { ShowtimeService } from '../services/showtime.service';

// Lịch chiếu công khai, không cần đăng nhập
@Controller('showtimes')
@ApiTags('Showtime')
@UseInterceptors(TransformResponseInterceptor)
export class ShowtimeController {
  constructor(private readonly showtimeService: ShowtimeService) {}

  @Get('')
  @ApiOperation({
    summary: 'Suất chiếu trong một ngày, lọc theo phim, rạp, nhóm theo rạp',
  })
  getListShowtime(@Query() query: GetShowtimesDto) {
    return this.showtimeService.getListShowtime(query);
  }
}
