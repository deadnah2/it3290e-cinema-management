import { ApiProperty } from '@nestjs/swagger';

import { IsNotEmpty, IsString, MaxLength } from 'class-validator';

export class PickupTicketDto {
  @ApiProperty({ example: 'VW5CE6UR', description: 'Mã đặt vé' })
  @IsString()
  @IsNotEmpty()
  @MaxLength(10)
  bookingCode: string;
}
