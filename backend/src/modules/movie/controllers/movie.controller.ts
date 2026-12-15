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

import { GetMoviesDto } from '../dto/get-movies.dto';
import { MovieService } from '../services/movie.service';

// Thông tin phim công khai, không cần đăng nhập
@Controller('movies')
@ApiTags('Movie')
@UseInterceptors(TransformResponseInterceptor)
export class MovieController {
  constructor(private readonly movieService: MovieService) {}

  @Get('')
  @ApiOperation({
    summary: 'Danh sách phim, lọc theo thể loại, trạng thái, tên',
  })
  getListMovie(@Query() query: GetMoviesDto) {
    return this.movieService.getListMovie(query);
  }

  @Get(':id')
  @ApiOperation({ summary: 'Chi tiết phim kèm thể loại' })
  getMovie(@Param('id', ParseIntPipe) id: number) {
    return this.movieService.getMovie(id);
  }
}
