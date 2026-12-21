import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';

import {
  IsDateString,
  IsEmail,
  IsIn,
  IsInt,
  IsNotEmpty,
  IsOptional,
  IsString,
  Matches,
  MaxLength,
  MinLength,
} from 'class-validator';

export class CreateEmployeeDto {
  @ApiProperty({ example: 'Trần Văn Bình' })
  @IsString()
  @IsNotEmpty()
  @MaxLength(100)
  fullName: string;

  @ApiProperty({ example: 'staff3.bk@cinemax.vn' })
  @IsEmail()
  @MaxLength(100)
  email: string;

  @ApiPropertyOptional({ example: '0910000009', description: 'Đúng 10 chữ số' })
  @IsOptional()
  @Matches(/^[0-9]{10}$/, { message: 'phone phải gồm đúng 10 chữ số' })
  phone?: string;

  @ApiProperty({ example: 'Cinema@123', minLength: 6 })
  @IsString()
  @MinLength(6)
  password: string;

  @ApiPropertyOptional({
    example: '2026-12-22',
    description: 'Ngày vào làm, không gửi là hôm nay',
  })
  @IsOptional()
  @Matches(/^\d{4}-\d{2}-\d{2}$/, {
    message: 'hiredDate phải có dạng YYYY-MM-DD',
  })
  @IsDateString({ strict: true })
  hiredDate?: string;

  @ApiPropertyOptional({
    enum: ['manager', 'staff'],
    example: 'staff',
    description: 'Không gửi là staff; chỉ admin tạo được manager',
  })
  @IsOptional()
  @IsIn(['manager', 'staff'])
  role?: 'manager' | 'staff';

  @ApiPropertyOptional({
    example: 1,
    description: 'Admin bắt buộc gửi, quản lý luôn tạo ở rạp mình',
  })
  @IsOptional()
  @IsInt()
  cinemaId?: number;
}
