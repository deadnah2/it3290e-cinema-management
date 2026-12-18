import { Body, Controller, Post, UseInterceptors } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';

import { IJwtPayload } from '@modules/auth/interfaces/jwt-payload.interface';

import { CurrentUser } from '@src/decorators/current-user.decorator';
import { JwtAuth } from '@src/decorators/jwt-auth.decorator';
import { Roles } from '@src/decorators/roles.decorator';
import { TransformResponseInterceptor } from '@src/interceptors/transform-response.interceptor';

import { CreateBookingDto } from '../dto/create-booking.dto';
import { BookingService } from '../services/booking.service';

@Controller('bookings')
@ApiTags('Booking')
@ApiBearerAuth()
@JwtAuth()
@UseInterceptors(TransformResponseInterceptor)
export class BookingController {
  constructor(private readonly bookingService: BookingService) {}

  @Post('')
  @Roles('customer')
  @ApiOperation({ summary: 'Khách giữ ghế, tạo đơn chờ thanh toán' })
  createBooking(
    @CurrentUser() user: IJwtPayload,
    @Body() body: CreateBookingDto,
  ) {
    return this.bookingService.createBooking(user.sub, body);
  }
}
