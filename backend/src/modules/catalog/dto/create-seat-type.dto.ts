import { ApiProperty } from '@nestjs/swagger';

import {
  IsBoolean,
  IsInt,
  IsNotEmpty,
  IsString,
  MaxLength,
  Min,
} from 'class-validator';

export class CreateSeatTypeDto {
  @ApiProperty({ example: 'Sweetbox' })
  @IsString()
  @IsNotEmpty()
  @MaxLength(20)
  name: string;

  @ApiProperty({ example: 30000, description: 'Số tiền cộng thêm vào giá vé' })
  @IsInt()
  @Min(0)
  surcharge: number;

  @ApiProperty({ example: true, description: 'Ghế đôi bán theo cặp' })
  @IsBoolean()
  isCouple: boolean;
}
