import { ApiProperty } from '@nestjs/swagger';

import { PaymentMethod } from '@prisma/client';
import { IsEnum } from 'class-validator';

import { GetQuoteDto } from './get-quote.dto';

export class PayBookingDto extends GetQuoteDto {
  @ApiProperty({
    enum: PaymentMethod,
    example: PaymentMethod.card,
    description: 'Khách online: card, e_wallet. Tại quầy: cash, card',
  })
  @IsEnum(PaymentMethod)
  method: PaymentMethod;
}
