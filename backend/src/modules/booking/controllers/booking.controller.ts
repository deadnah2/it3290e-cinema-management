import {
  Body,
  Controller,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  ParseIntPipe,
  Post,
  Query,
  UseInterceptors,
} from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';

import { IJwtPayload } from '@modules/auth/interfaces/jwt-payload.interface';

import { CurrentUser } from '@src/decorators/current-user.decorator';
import { JwtAuth } from '@src/decorators/jwt-auth.decorator';
import { Roles } from '@src/decorators/roles.decorator';
import { TransformResponseInterceptor } from '@src/interceptors/transform-response.interceptor';

import { CreateBookingDto } from '../dto/create-booking.dto';
import { GetQuoteDto } from '../dto/get-quote.dto';
import { PayBookingDto } from '../dto/pay-booking.dto';
import { BookingService } from '../services/booking.service';

@Controller('bookings')
@ApiTags('Booking')
@ApiBearerAuth()
@JwtAuth()
@UseInterceptors(TransformResponseInterceptor)
export class BookingController {
  constructor(private readonly bookingService: BookingService) {}

  @Post('')
  @Roles('customer', 'staff', 'manager')
  @ApiOperation({
    summary: 'Giữ ghế, tạo đơn chờ thanh toán (khách online hoặc quầy)',
  })
  createBooking(
    @CurrentUser() user: IJwtPayload,
    @Body() body: CreateBookingDto,
  ) {
    return this.bookingService.createBooking(user, body);
  }

  @Get(':id/quote')
  @Roles('customer', 'staff', 'manager')
  @ApiOperation({ summary: 'Báo giá đơn sau khi áp mã giảm giá và dùng điểm' })
  getQuote(
    @CurrentUser() user: IJwtPayload,
    @Param('id', ParseIntPipe) id: number,
    @Query() query: GetQuoteDto,
  ) {
    return this.bookingService.getQuote(user, id, query);
  }

  @Post(':id/pay')
  @Roles('customer', 'staff', 'manager')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({
    summary:
      'Thanh toán đơn: khách online thẻ hoặc ví (giả lập), quầy tiền mặt hoặc thẻ',
  })
  payBooking(
    @CurrentUser() user: IJwtPayload,
    @Param('id', ParseIntPipe) id: number,
    @Body() body: PayBookingDto,
  ) {
    return this.bookingService.payBooking(user, id, body);
  }

  @Post(':id/cancel')
  @Roles('customer', 'staff', 'manager')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Huỷ đơn đang chờ thanh toán, ghế trống lại ngay' })
  cancelBooking(
    @CurrentUser() user: IJwtPayload,
    @Param('id', ParseIntPipe) id: number,
  ) {
    return this.bookingService.cancelBooking(user, id);
  }
}
