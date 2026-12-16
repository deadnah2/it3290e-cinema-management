import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';

import { Type } from 'class-transformer';
import { IsDateString, IsInt, IsOptional, Matches } from 'class-validator';

export class GetShowtimesDto {
  @ApiProperty({
    example: '2026-12-16',
    description: 'Ngày chiếu theo giờ Việt Nam',
  })
  @Matches(/^\d{4}-\d{2}-\d{2}$/, { message: 'date phải có dạng YYYY-MM-DD' })
  @IsDateString({ strict: true })
  date: string;

  @ApiPropertyOptional({ example: 1, description: 'Lọc theo phim' })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  movieId?: number;

  @ApiPropertyOptional({ example: 1, description: 'Lọc theo rạp' })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  cinemaId?: number;
}
