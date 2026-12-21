import { ApiProperty } from '@nestjs/swagger';

import { LanguageVersion } from '@prisma/client';
import { Type } from 'class-transformer';
import { IsDate, IsEnum, IsIn, IsInt, Min } from 'class-validator';

// Định dạng dùng đúng giá trị trong DB, giống GET /showtimes
export const SCREEN_FORMATS = ['2D', '3D', 'IMAX'];

export class CreateShowtimeDto {
  @ApiProperty({ example: 2 })
  @IsInt()
  movieId: number;

  @ApiProperty({ example: 1 })
  @IsInt()
  roomId: number;

  @ApiProperty({
    example: '2026-12-26T21:00:00+07:00',
    description: 'Giờ bắt đầu, giờ kết thúc do DB tự tính',
  })
  @Type(() => Date)
  @IsDate()
  startTime: Date;

  @ApiProperty({ enum: SCREEN_FORMATS, example: '2D' })
  @IsIn(SCREEN_FORMATS)
  format: string;

  @ApiProperty({ enum: LanguageVersion, example: LanguageVersion.subtitle })
  @IsEnum(LanguageVersion)
  languageVersion: LanguageVersion;

  @ApiProperty({ example: 90000 })
  @IsInt()
  @Min(1)
  basePrice: number;
}
