import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';

import { Type } from 'class-transformer';
import { IsDateString, IsInt, IsOptional, Matches } from 'class-validator';

// Tham số chung của mọi báo cáo: khoảng ngày chiếu theo giờ Việt Nam và rạp
export class GetReportDto {
  @ApiProperty({ example: '2026-12-01', description: 'Từ ngày, giờ Việt Nam' })
  @Matches(/^\d{4}-\d{2}-\d{2}$/, { message: 'from phải có dạng YYYY-MM-DD' })
  @IsDateString({ strict: true })
  from: string;

  @ApiProperty({
    example: '2026-12-31',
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
}
