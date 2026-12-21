import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';

import { Type } from 'class-transformer';
import {
  ArrayNotEmpty,
  IsArray,
  IsInt,
  IsOptional,
  Matches,
  Min,
  ValidateNested,
} from 'class-validator';

class BookingSeatDto {
  @ApiProperty({ example: 333 })
  @IsInt()
  seatId: number;

  @ApiProperty({ example: 1, description: 'Loại vé: người lớn, HSSV, trẻ em' })
  @IsInt()
  ticketTypeId: number;
}

class BookingProductDto {
  @ApiProperty({ example: 1 })
  @IsInt()
  productId: number;

  @ApiProperty({ example: 2 })
  @IsInt()
  @Min(1)
  quantity: number;
}

export class CreateBookingDto {
  @ApiProperty({ example: 431 })
  @IsInt()
  showtimeId: number;

  @ApiProperty({ type: [BookingSeatDto] })
  @IsArray()
  @ArrayNotEmpty()
  @ValidateNested({ each: true })
  @Type(() => BookingSeatDto)
  seats: BookingSeatDto[];

  @ApiPropertyOptional({ type: [BookingProductDto] })
  @IsOptional()
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => BookingProductDto)
  products?: BookingProductDto[];

  @ApiPropertyOptional({
    example: '0912000001',
    description: 'Chỉ nhân viên gửi: SĐT thành viên để khách được cộng điểm',
  })
  @IsOptional()
  @Matches(/^[0-9]{10}$/, { message: 'customerPhone phải gồm đúng 10 chữ số' })
  customerPhone?: string;
}
