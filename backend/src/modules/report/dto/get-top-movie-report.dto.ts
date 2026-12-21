import { ApiPropertyOptional } from '@nestjs/swagger';

import { Type } from 'class-transformer';
import { IsInt, IsOptional, Min } from 'class-validator';

import { GetReportDto } from './get-report.dto';

export class GetTopMovieReportDto extends GetReportDto {
  @ApiPropertyOptional({ example: 5, description: 'Bỏ trống là lấy mọi phim' })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  limit?: number;
}
