import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';

import { AgeRating } from '@prisma/client';
import {
  ArrayNotEmpty,
  ArrayUnique,
  IsArray,
  IsDateString,
  IsEnum,
  IsInt,
  IsNotEmpty,
  IsOptional,
  IsString,
  Matches,
  MaxLength,
  Min,
} from 'class-validator';

export class CreateMovieDto {
  @ApiProperty({ example: 'Mùa Đông Ở Sa Pa' })
  @IsString()
  @IsNotEmpty()
  @MaxLength(200)
  title: string;

  @ApiPropertyOptional({ example: 'Một câu chuyện tình trên núi' })
  @IsOptional()
  @IsString()
  description?: string;

  @ApiProperty({ example: 110, description: 'Thời lượng, phút' })
  @IsInt()
  @Min(1)
  durationMin: number;

  @ApiProperty({ example: '2027-01-10', description: 'Ngày khởi chiếu' })
  @Matches(/^\d{4}-\d{2}-\d{2}$/, {
    message: 'releaseDate phải có dạng YYYY-MM-DD',
  })
  @IsDateString({ strict: true })
  releaseDate: string;

  @ApiProperty({ enum: AgeRating, example: AgeRating.T13 })
  @IsEnum(AgeRating)
  ageRating: AgeRating;

  @ApiPropertyOptional({ example: 'Tiếng Việt' })
  @IsOptional()
  @IsString()
  @MaxLength(30)
  language?: string;

  @ApiPropertyOptional({ example: 'Nguyễn Văn A' })
  @IsOptional()
  @IsString()
  @MaxLength(100)
  director?: string;

  @ApiPropertyOptional({ example: 'https://example.com/poster.jpg' })
  @IsOptional()
  @IsString()
  @MaxLength(500)
  posterUrl?: string;

  @ApiPropertyOptional({ example: 'https://example.com/trailer.mp4' })
  @IsOptional()
  @IsString()
  @MaxLength(500)
  trailerUrl?: string;

  @ApiProperty({ example: [4, 6], description: 'Thể loại (GET /genres)' })
  @IsArray()
  @ArrayNotEmpty()
  @ArrayUnique()
  @IsInt({ each: true })
  genreIds: number[];
}
