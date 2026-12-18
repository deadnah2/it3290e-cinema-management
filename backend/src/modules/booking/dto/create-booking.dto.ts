import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';

import { Type } from 'class-transformer';
import {
  ArrayNotEmpty,
  IsArray,
  IsInt,
  IsOptional,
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
}
