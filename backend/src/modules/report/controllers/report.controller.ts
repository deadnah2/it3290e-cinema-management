import { Controller, Get, Query, UseInterceptors } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';

import { IJwtPayload } from '@modules/auth/interfaces/jwt-payload.interface';

import { CurrentUser } from '@src/decorators/current-user.decorator';
import { JwtAuth } from '@src/decorators/jwt-auth.decorator';
import { Roles } from '@src/decorators/roles.decorator';
import { TransformResponseInterceptor } from '@src/interceptors/transform-response.interceptor';

import { GetReportDto } from '../dto/get-report.dto';
import { GetRevenueReportDto } from '../dto/get-revenue-report.dto';
import { ReportService } from '../services/report.service';

@Controller('reports')
@ApiTags('Report')
@ApiBearerAuth()
@JwtAuth()
@Roles('manager', 'admin')
@UseInterceptors(TransformResponseInterceptor)
export class ReportController {
  constructor(private readonly reportService: ReportService) {}

  @Get('revenue')
  @ApiOperation({ summary: 'Doanh thu vé và đồ ăn theo ngày hoặc tháng' })
  getRevenueReport(
    @CurrentUser() user: IJwtPayload,
    @Query() query: GetRevenueReportDto,
  ) {
    return this.reportService.getRevenueReport(user, query);
  }

  @Get('top-products')
  @ApiOperation({ summary: 'Đồ ăn bán chạy' })
  getTopProductReport(
    @CurrentUser() user: IJwtPayload,
    @Query() query: GetReportDto,
  ) {
    return this.reportService.getTopProductReport(user, query);
  }
}
