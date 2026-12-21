import {
  Body,
  Controller,
  HttpCode,
  HttpStatus,
  Param,
  Post,
  UseInterceptors,
} from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';

import { IJwtPayload } from '@modules/auth/interfaces/jwt-payload.interface';

import { CurrentUser } from '@src/decorators/current-user.decorator';
import { IsPublic } from '@src/decorators/is-public.decorator';
import { JwtAuth } from '@src/decorators/jwt-auth.decorator';
import { Roles } from '@src/decorators/roles.decorator';
import { TransformResponseInterceptor } from '@src/interceptors/transform-response.interceptor';

import { CheckInDto } from '../dto/check-in.dto';
import { PickupTicketDto } from '../dto/pickup-ticket.dto';
import { TicketService } from '../services/ticket.service';

// Đường dẫn khác tiền tố (kiosk, counter, tickets, check-in) nên controller không đặt tiền tố chung
@Controller()
@ApiTags('Ticket')
@ApiBearerAuth()
@JwtAuth()
@UseInterceptors(TransformResponseInterceptor)
export class TicketController {
  constructor(private readonly ticketService: TicketService) {}

  @Post('kiosk/pickup')
  @IsPublic()
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Máy tự động in vé theo mã đặt vé' })
  pickupAtKiosk(@Body() body: PickupTicketDto) {
    return this.ticketService.pickupTickets(body.bookingCode, null);
  }

  @Post('counter/pickup')
  @Roles('staff', 'manager')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Nhân viên quầy in vé theo mã đặt vé' })
  pickupAtCounter(
    @CurrentUser() user: IJwtPayload,
    @Body() body: PickupTicketDto,
  ) {
    return this.ticketService.pickupTickets(body.bookingCode, user);
  }

  @Post('tickets/:ticketCode/reprint')
  @Roles('staff', 'manager')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'In lại một vé bị mất, khi vé chưa vào cửa' })
  reprintTicket(
    @CurrentUser() user: IJwtPayload,
    @Param('ticketCode') ticketCode: string,
  ) {
    return this.ticketService.reprintTicket(user, ticketCode);
  }

  @Post('check-in')
  @Roles('staff', 'manager')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Soát vé ở cửa phòng chiếu bằng mã vé quét từ QR' })
  checkIn(@CurrentUser() user: IJwtPayload, @Body() body: CheckInDto) {
    return this.ticketService.checkIn(user, body.ticketCode);
  }
}
