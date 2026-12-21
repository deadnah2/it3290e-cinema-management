import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';

import { DiscountType } from '@prisma/client';
import { Type } from 'class-transformer';
import {
  IsDate,
  IsEnum,
  IsInt,
  IsOptional,
  IsString,
  Matches,
  MaxLength,
  Min,
} from 'class-validator';

// Giảm tối đa 100%, ngày kết thúc sau ngày bắt đầu: để CHECK của bảng voucher kiểm, sửa một phần cũng bị chặn
export class CreateVoucherDto {
  @ApiProperty({ example: 'TET2027' })
  @Matches(/^[A-Z0-9]{3,20}$/, {
    message: 'code chỉ gồm chữ in hoa và số, từ 3 đến 20 ký tự',
  })
  code: string;

  @ApiPropertyOptional({ example: 'Giảm 20% dịp Tết' })
  @IsOptional()
  @IsString()
  @MaxLength(255)
  description?: string;

  @ApiProperty({ enum: DiscountType, example: DiscountType.percent })
  @IsEnum(DiscountType)
  discountType: DiscountType;

  @ApiProperty({
    example: 20,
    description: 'percent: số phần trăm, tối đa 100. fixed: số tiền giảm',
  })
  @IsInt()
  @Min(1)
  discountValue: number;

  @ApiPropertyOptional({
    example: 100000,
    description: 'Đơn tối thiểu, mặc định 0',
  })
  @IsOptional()
  @IsInt()
  @Min(0)
  minOrderAmount?: number;

  @ApiProperty({ example: '2027-01-25T00:00:00+07:00' })
  @Type(() => Date)
  @IsDate()
  startDate: Date;

  @ApiProperty({ example: '2027-02-05T00:00:00+07:00' })
  @Type(() => Date)
  @IsDate()
  endDate: Date;

  @ApiPropertyOptional({
    example: 500,
    description: 'Số lượt dùng tối đa, bỏ trống là không giới hạn',
  })
  @IsOptional()
  @IsInt()
  @Min(1)
  usageLimit?: number;
}
