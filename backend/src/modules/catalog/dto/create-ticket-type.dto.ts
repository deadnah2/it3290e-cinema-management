import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';

import {
  IsInt,
  IsNotEmpty,
  IsOptional,
  IsString,
  MaxLength,
  Min,
} from 'class-validator';

export class CreateTicketTypeDto {
  @ApiProperty({ example: 'Người cao tuổi' })
  @IsString()
  @IsNotEmpty()
  @MaxLength(30)
  name: string;

  @ApiProperty({ example: 20000, description: 'Số tiền trừ vào giá vé' })
  @IsInt()
  @Min(0)
  discount: number;

  @ApiPropertyOptional({ example: 'Xuất trình CCCD khi soát vé' })
  @IsOptional()
  @IsString()
  @MaxLength(255)
  description?: string;
}
