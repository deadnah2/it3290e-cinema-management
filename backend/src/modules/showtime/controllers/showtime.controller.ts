import {
  Controller,
  Get,
  Param,
  ParseIntPipe,
  Query,
  UseInterceptors,
} from '@nestjs/common';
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

  @Get(':id/seats')
  @ApiOperation({ summary: 'Sơ đồ ghế của suất, kèm trạng thái từng ghế' })
  getListSeat(@Param('id', ParseIntPipe) id: number) {
    return this.showtimeService.getListSeat(id);
  }
}
