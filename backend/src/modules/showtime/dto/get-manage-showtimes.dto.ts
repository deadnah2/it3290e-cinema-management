import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';

import { ShowtimeStatus } from '@prisma/client';
import { Type } from 'class-transformer';
import {
  IsDateString,
  IsEnum,
  IsInt,
  IsOptional,
  Matches,
} from 'class-validator';

export class GetManageShowtimesDto {
  @ApiProperty({ example: '2026-12-22', description: 'Từ ngày, giờ Việt Nam' })
  @Matches(/^\d{4}-\d{2}-\d{2}$/, { message: 'from phải có dạng YYYY-MM-DD' })
  @IsDateString({ strict: true })
  from: string;

  @ApiProperty({
    example: '2026-12-28',
    description: 'Đến hết ngày này, giờ Việt Nam',
  })
  @Matches(/^\d{4}-\d{2}-\d{2}$/, { message: 'to phải có dạng YYYY-MM-DD' })
  @IsDateString({ strict: true })
  to: string;

  @ApiPropertyOptional({
    example: 1,
    description: 'Chỉ admin dùng, quản lý luôn xem rạp mình',
  })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  cinemaId?: number;

  @ApiPropertyOptional({ enum: ShowtimeStatus })
  @IsOptional()
  @IsEnum(ShowtimeStatus)
  status?: ShowtimeStatus;
}
