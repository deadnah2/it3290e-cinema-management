import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';

import {
  IsNotEmpty,
  IsOptional,
  IsString,
  Matches,
  MaxLength,
} from 'class-validator';

export class CreateCinemaDto {
  @ApiProperty({ example: 'CinemaX Hà Đông' })
  @IsString()
  @IsNotEmpty()
  @MaxLength(100)
  name: string;

  @ApiProperty({ example: '10 Trần Phú, Hà Đông' })
  @IsString()
  @IsNotEmpty()
  @MaxLength(255)
  address: string;

  @ApiProperty({ example: 'Hà Nội' })
  @IsString()
  @IsNotEmpty()
  @MaxLength(50)
  city: string;

  @ApiPropertyOptional({
    example: '0243868003',
    description: '8 đến 15 chữ số',
  })
  @IsOptional()
  @Matches(/^[0-9]{8,15}$/, { message: 'hotline phải gồm 8 đến 15 chữ số' })
  hotline?: string;
}
