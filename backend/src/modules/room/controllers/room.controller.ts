import {
  Body,
  Controller,
  Get,
  Param,
  ParseIntPipe,
  Patch,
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

import { CreateRoomDto } from '../dto/create-room.dto';
import { GetManageRoomsDto } from '../dto/get-manage-rooms.dto';
import { UpdateRoomDto } from '../dto/update-room.dto';
import { UpdateSeatDto } from '../dto/update-seat.dto';
import { RoomService } from '../services/room.service';

// Quản lý sửa phòng, ghế của rạp mình, admin mọi rạp
// Đường dẫn khác tiền tố (manage, rooms, seats) nên controller không đặt tiền tố chung
@Controller()
@ApiTags('Room')
@ApiBearerAuth()
@JwtAuth()
@Roles('manager', 'admin')
@UseInterceptors(TransformResponseInterceptor)
export class RoomController {
  constructor(private readonly roomService: RoomService) {}

  @Get('manage/rooms')
  @ApiOperation({ summary: 'Phòng kèm sơ đồ ghế, cả ghế hỏng' })
  getListManageRoom(
    @CurrentUser() user: IJwtPayload,
    @Query() query: GetManageRoomsDto,
  ) {
    return this.roomService.getListManageRoom(user, query);
  }

  @Post('rooms')
  @ApiOperation({ summary: 'Tạo phòng, sinh ghế theo số hàng và số cột' })
  createRoom(@CurrentUser() user: IJwtPayload, @Body() body: CreateRoomDto) {
    return this.roomService.createRoom(user, body);
  }

  @Patch('rooms/:id')
  @ApiOperation({
    summary:
      'Đổi tên, loại phòng; không hạ loại khi còn suất định dạng cao hơn',
  })
  updateRoom(
    @CurrentUser() user: IJwtPayload,
    @Param('id', ParseIntPipe) id: number,
    @Body() body: UpdateRoomDto,
  ) {
    return this.roomService.updateRoom(user, id, body);
  }

  @Patch('seats/:id')
  @ApiOperation({ summary: 'Đổi loại ghế, đánh dấu ghế hỏng' })
  updateSeat(
    @CurrentUser() user: IJwtPayload,
    @Param('id', ParseIntPipe) id: number,
    @Body() body: UpdateSeatDto,
  ) {
    return this.roomService.updateSeat(user, id, body);
  }
}
