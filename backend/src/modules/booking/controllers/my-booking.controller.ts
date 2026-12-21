import { Controller, Get, Param, UseInterceptors } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';

import { IJwtPayload } from '@modules/auth/interfaces/jwt-payload.interface';

import { CurrentUser } from '@src/decorators/current-user.decorator';
import { JwtAuth } from '@src/decorators/jwt-auth.decorator';
import { Roles } from '@src/decorators/roles.decorator';
import { TransformResponseInterceptor } from '@src/interceptors/transform-response.interceptor';

import { BookingService } from '../services/booking.service';

@Controller('me/bookings')
@ApiTags('Booking')
@ApiBearerAuth()
@JwtAuth()
@Roles('customer')
@UseInterceptors(TransformResponseInterceptor)
export class MyBookingController {
  constructor(private readonly bookingService: BookingService) {}

  @Get('')
  @ApiOperation({ summary: 'Danh sách đơn đã trả của khách' })
  getListMyBooking(@CurrentUser() user: IJwtPayload) {
    return this.bookingService.getListMyBooking(user.sub);
  }

  @Get(':bookingCode')
  @ApiOperation({ summary: 'Chi tiết một đơn, kèm mã từng vé để vẽ QR' })
  getMyBooking(
    @CurrentUser() user: IJwtPayload,
    @Param('bookingCode') bookingCode: string,
  ) {
    return this.bookingService.getMyBooking(user.sub, bookingCode);
  }
}
