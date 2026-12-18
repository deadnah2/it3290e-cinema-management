import { ApiPropertyOptional } from '@nestjs/swagger';

import { Type } from 'class-transformer';
import { IsInt, IsOptional, IsString, MaxLength } from 'class-validator';

export class GetQuoteDto {
  @ApiPropertyOptional({ example: 'GIAM10', description: 'Mã giảm giá' })
  @IsOptional()
  @IsString()
  @MaxLength(20)
  voucherCode?: string;

  @ApiPropertyOptional({
    example: 30,
    description: 'Số điểm muốn dùng, 1 điểm = 1.000đ',
  })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  points?: number;
}
