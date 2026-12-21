import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  ParseIntPipe,
  Patch,
  Post,
  UseInterceptors,
} from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';

import { JwtAuth } from '@src/decorators/jwt-auth.decorator';
import { Roles } from '@src/decorators/roles.decorator';
import { TransformResponseInterceptor } from '@src/interceptors/transform-response.interceptor';

import { CreateVoucherDto } from '../dto/create-voucher.dto';
import { UpdateVoucherDto } from '../dto/update-voucher.dto';
import { VoucherService } from '../services/voucher.service';

@Controller('vouchers')
@ApiTags('Voucher')
@ApiBearerAuth()
@JwtAuth()
@Roles('admin')
@UseInterceptors(TransformResponseInterceptor)
export class VoucherController {
  constructor(private readonly voucherService: VoucherService) {}

  @Get('')
  @ApiOperation({ summary: 'Danh sách mã giảm giá kèm số lượt đã dùng' })
  getListVoucher() {
    return this.voucherService.getListVoucher();
  }

  @Post('')
  @ApiOperation({ summary: 'Tạo mã giảm giá' })
  createVoucher(@Body() body: CreateVoucherDto) {
    return this.voucherService.createVoucher(body);
  }

  @Patch(':id')
  @ApiOperation({ summary: 'Sửa mã giảm giá' })
  updateVoucher(
    @Param('id', ParseIntPipe) id: number,
    @Body() body: UpdateVoucherDto,
  ) {
    return this.voucherService.updateVoucher(id, body);
  }

  @Delete(':id')
  @ApiOperation({ summary: 'Xoá mã chưa đơn nào dùng' })
  deleteVoucher(@Param('id', ParseIntPipe) id: number) {
    return this.voucherService.deleteVoucher(id);
  }
}
