import { ApiPropertyOptional } from '@nestjs/swagger';

import { Type } from 'class-transformer';
import {
  IsEnum,
  IsInt,
  IsOptional,
  IsString,
  MaxLength,
} from 'class-validator';

import { MovieStatus } from '../enums/movie-status.enum';

export class GetMoviesDto {
  @ApiPropertyOptional({ example: 1, description: 'Lọc theo thể loại' })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  genreId?: number;

  @ApiPropertyOptional({
    enum: MovieStatus,
    description:
      'now_showing: đã khởi chiếu và còn suất chưa chiếu. coming_soon: chưa tới ngày khởi chiếu',
  })
  @IsOptional()
  @IsEnum(MovieStatus)
  status?: MovieStatus;

  @ApiPropertyOptional({
    example: 'bầu trời',
    description: 'Tìm theo tên phim, không phân biệt hoa thường',
  })
  @IsOptional()
  @IsString()
  @MaxLength(200)
  search?: string;
}
