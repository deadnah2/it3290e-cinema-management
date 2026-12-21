import { ApiPropertyOptional } from '@nestjs/swagger';

import {
  IsIn,
  IsNotEmpty,
  IsOptional,
  IsString,
  MaxLength,
} from 'class-validator';

import { SCREEN_FORMATS } from '@modules/showtime/dto/create-showtime.dto';

// Sơ đồ ghế không sửa ở đây, từng ghế sửa bằng PATCH /seats/:id
export class UpdateRoomDto {
  @ApiPropertyOptional({ example: 'P4 VIP' })
  @IsOptional()
  @IsString()
  @IsNotEmpty()
  @MaxLength(20)
  name?: string;

  @ApiPropertyOptional({ enum: SCREEN_FORMATS, example: 'IMAX' })
  @IsOptional()
  @IsIn(SCREEN_FORMATS)
  roomType?: string;
}
