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

import { CreateMovieDto } from '../dto/create-movie.dto';
import { UpdateMovieDto } from '../dto/update-movie.dto';
import { MovieService } from '../services/movie.service';

// Admin quản lý phim; xem phim công khai ở MovieController
@Controller('movies')
@ApiTags('Movie')
@ApiBearerAuth()
@JwtAuth()
@Roles('admin')
@UseInterceptors(TransformResponseInterceptor)
export class MovieManageController {
  constructor(private readonly movieService: MovieService) {}

  @Post('')
  @ApiOperation({ summary: 'Thêm phim kèm thể loại' })
  createMovie(@Body() body: CreateMovieDto) {
    return this.movieService.createMovie(body);
  }

  @Patch(':id')
  @ApiOperation({
    summary:
      'Sửa phim; phim đã có suất thì không đổi thời lượng, ngày khởi chiếu',
  })
  updateMovie(
    @Param('id', ParseIntPipe) id: number,
    @Body() body: UpdateMovieDto,
  ) {
    return this.movieService.updateMovie(id, body);
  }

  @Delete(':id')
  @ApiOperation({ summary: 'Xoá phim chưa có suất chiếu' })
  deleteMovie(@Param('id', ParseIntPipe) id: number) {
    return this.movieService.deleteMovie(id);
  }
}
