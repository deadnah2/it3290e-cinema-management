import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';

import { Gender } from '@prisma/client';
import {
  IsDateString,
  IsEmail,
  IsEnum,
  IsNotEmpty,
  IsOptional,
  IsString,
  Matches,
  MaxLength,
  MinLength,
} from 'class-validator';

export class RegisterDto {
  @ApiProperty({ example: 'Nguyễn Văn A' })
  @IsString()
  @IsNotEmpty()
  @MaxLength(100)
  fullName: string;

  @ApiProperty({ example: 'vana@gmail.com' })
  @IsEmail()
  @MaxLength(100)
  email: string;

  @ApiProperty({ example: '0912345678', description: 'Đúng 10 chữ số' })
  @Matches(/^[0-9]{10}$/, { message: 'phone phải gồm đúng 10 chữ số' })
  phone: string;

  @ApiProperty({ example: 'Cinema@123', minLength: 6 })
  @IsString()
  @MinLength(6)
  password: string;

  @ApiPropertyOptional({ example: '2004-05-20', description: 'Ngày sinh' })
  @IsOptional()
  @IsDateString()
  dob?: string;

  @ApiPropertyOptional({ enum: Gender })
  @IsOptional()
  @IsEnum(Gender)
  gender?: Gender;
}
