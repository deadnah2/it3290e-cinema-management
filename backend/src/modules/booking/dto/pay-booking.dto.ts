import { ApiProperty } from '@nestjs/swagger';

import { PaymentMethod } from '@prisma/client';
import { IsIn } from 'class-validator';

import { GetQuoteDto } from './get-quote.dto';

// Khách trả online chỉ bằng thẻ hoặc ví, tiền mặt chỉ có ở quầy
const ONLINE_METHODS = [PaymentMethod.card, PaymentMethod.e_wallet];

export class PayBookingDto extends GetQuoteDto {
  @ApiProperty({ enum: ONLINE_METHODS, example: PaymentMethod.card })
  @IsIn(ONLINE_METHODS)
  method: PaymentMethod;
}
