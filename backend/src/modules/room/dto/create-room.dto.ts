import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';

import {
  IsIn,
  IsInt,
  IsNotEmpty,
  IsOptional,
  IsString,
  Max,
  MaxLength,
  Min,
} from 'class-validator';

import { SCREEN_FORMATS } from '@modules/showtime/dto/create-showtime.dto';

export class CreateRoomDto {
  @ApiPropertyOptional({
    example: 1,
    description: 'Admin bắt buộc gửi, quản lý luôn tạo ở rạp mình',
  })
  @IsOptional()
  @IsInt()
  cinemaId?: number;

  @ApiProperty({ example: 'P4' })
  @IsString()
  @IsNotEmpty()
  @MaxLength(20)
  name: string;

  @ApiProperty({
    enum: SCREEN_FORMATS,
    example: '3D',
    description: 'Định dạng cao nhất phòng chiếu được',
  })
  @IsIn(SCREEN_FORMATS)
  roomType: string;

  @ApiProperty({ example: 8, description: 'Số hàng ghế, đặt tên A, B, C...' })
  @IsInt()
  @Min(1)
  @Max(26)
  rows: number;

  @ApiProperty({ example: 12, description: 'Số ghế mỗi hàng, đánh số từ 1' })
  @IsInt()
  @Min(1)
  @Max(50)
  columns: number;

  @ApiProperty({ example: 1, description: 'Loại ghế đơn cho mọi ghế' })
  @IsInt()
  seatTypeId: number;
}
