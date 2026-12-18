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
  @Roles('customer')
  @ApiOperation({ summary: 'Khách giữ ghế, tạo đơn chờ thanh toán' })
  createBooking(
    @CurrentUser() user: IJwtPayload,
    @Body() body: CreateBookingDto,
  ) {
    return this.bookingService.createBooking(user.sub, body);
  }

  @Get(':id/quote')
  @Roles('customer')
  @ApiOperation({ summary: 'Báo giá đơn sau khi áp mã giảm giá và dùng điểm' })
  getQuote(
    @CurrentUser() user: IJwtPayload,
    @Param('id', ParseIntPipe) id: number,
    @Query() query: GetQuoteDto,
  ) {
    return this.bookingService.getQuote(user.sub, id, query);
  }

  @Post(':id/pay')
  @Roles('customer')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Khách thanh toán đơn bằng thẻ hoặc ví (giả lập)' })
  payBooking(
    @CurrentUser() user: IJwtPayload,
    @Param('id', ParseIntPipe) id: number,
    @Body() body: PayBookingDto,
  ) {
    return this.bookingService.payBooking(user.sub, id, body);
  }
}
