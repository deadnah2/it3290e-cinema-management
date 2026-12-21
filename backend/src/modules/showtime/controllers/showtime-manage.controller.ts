import {
  Body,
  Controller,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  ParseIntPipe,
  Patch,
  Post,
  Query,
  UseInterceptors,
} from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';

import { IJwtPayload } from '@modules/auth/interfaces/jwt-payload.interface';

import { CurrentUser } from '@src/decorators/current-user.decorator';
import { JwtAuth } from '@src/decorators/jwt-auth.decorator';
import { Roles } from '@src/decorators/roles.decorator';
import { TransformResponseInterceptor } from '@src/interceptors/transform-response.interceptor';

import { CreateShowtimeDto } from '../dto/create-showtime.dto';
import { GetManageShowtimesDto } from '../dto/get-manage-showtimes.dto';
import { UpdateShowtimeDto } from '../dto/update-showtime.dto';
import { ShowtimeService } from '../services/showtime.service';

// Quản lý rạp xếp suất của rạp mình, admin mọi rạp; xem lịch công khai ở ShowtimeController
// Đường dẫn khác tiền tố (manage, showtimes) nên controller không đặt tiền tố chung
@Controller()
@ApiTags('Showtime')
@ApiBearerAuth()
@JwtAuth()
@Roles('manager', 'admin')
@UseInterceptors(TransformResponseInterceptor)
export class ShowtimeManageController {
  constructor(private readonly showtimeService: ShowtimeService) {}

  @Get('manage/showtimes')
  @ApiOperation({
    summary: 'Danh sách suất cho màn quản lý, kể cả suất đã chiếu, đã huỷ',
  })
  getListManageShowtime(
    @CurrentUser() user: IJwtPayload,
    @Query() query: GetManageShowtimesDto,
  ) {
    return this.showtimeService.getListManageShowtime(user, query);
  }

  @Post('showtimes')
  @ApiOperation({ summary: 'Tạo suất chiếu' })
  createShowtime(
    @CurrentUser() user: IJwtPayload,
    @Body() body: CreateShowtimeDto,
  ) {
    return this.showtimeService.createShowtime(user, body);
  }

  @Patch('showtimes/:id')
  @ApiOperation({
    summary: 'Sửa suất; đã bán vé thì không đổi phòng, giờ, phim, định dạng',
  })
  updateShowtime(
    @CurrentUser() user: IJwtPayload,
    @Param('id', ParseIntPipe) id: number,
    @Body() body: UpdateShowtimeDto,
  ) {
    return this.showtimeService.updateShowtime(user, id, body);
  }

  @Post('showtimes/:id/cancel')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Huỷ suất, hoàn tiền và điểm cho đơn đã trả' })
  cancelShowtime(
    @CurrentUser() user: IJwtPayload,
    @Param('id', ParseIntPipe) id: number,
  ) {
    return this.showtimeService.cancelShowtime(user, id);
  }
}
