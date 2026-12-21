import { ApiProperty } from '@nestjs/swagger';

import { IsNotEmpty, IsString, MaxLength } from 'class-validator';

export class CheckInDto {
  @ApiProperty({ example: 'BH8Q5VQX8V', description: 'Mã vé, quét từ QR' })
  @IsString()
  @IsNotEmpty()
  @MaxLength(12)
  ticketCode: string;
}
