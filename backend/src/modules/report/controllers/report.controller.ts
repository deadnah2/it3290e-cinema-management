import { Controller, Get, Query, UseInterceptors } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';

import { IJwtPayload } from '@modules/auth/interfaces/jwt-payload.interface';

import { CurrentUser } from '@src/decorators/current-user.decorator';
import { JwtAuth } from '@src/decorators/jwt-auth.decorator';
import { Roles } from '@src/decorators/roles.decorator';
import { TransformResponseInterceptor } from '@src/interceptors/transform-response.interceptor';

import { GetReportDto } from '../dto/get-report.dto';
import { GetRevenueReportDto } from '../dto/get-revenue-report.dto';
import { GetTopMovieReportDto } from '../dto/get-top-movie-report.dto';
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

  @Get('occupancy')
  @ApiOperation({ summary: 'Tỉ lệ lấp ghế từng suất' })
  getOccupancyReport(
    @CurrentUser() user: IJwtPayload,
    @Query() query: GetReportDto,
  ) {
    return this.reportService.getOccupancyReport(user, query);
  }

  @Get('top-movies')
  @ApiOperation({ summary: 'Phim doanh thu cao nhất' })
  getTopMovieReport(
    @CurrentUser() user: IJwtPayload,
    @Query() query: GetTopMovieReportDto,
  ) {
    return this.reportService.getTopMovieReport(user, query);
  }

  @Get('revenue-by-ticket-type')
  @ApiOperation({ summary: 'Doanh thu vé theo loại vé và định dạng' })
  getTicketTypeReport(
    @CurrentUser() user: IJwtPayload,
    @Query() query: GetReportDto,
  ) {
    return this.reportService.getTicketTypeReport(user, query);
  }

  @Get('no-show')
  @ApiOperation({ summary: 'Tỉ lệ mua vé mà không đến, theo phim' })
  getNoShowReport(
    @CurrentUser() user: IJwtPayload,
    @Query() query: GetReportDto,
  ) {
    return this.reportService.getNoShowReport(user, query);
  }

  @Get('peak-hours')
  @ApiOperation({ summary: 'Số vé theo thứ trong tuần và giờ chiếu' })
  getPeakHourReport(
    @CurrentUser() user: IJwtPayload,
    @Query() query: GetReportDto,
  ) {
    return this.reportService.getPeakHourReport(user, query);
  }

  @Get('top-customers')
  @Roles('admin')
  @ApiOperation({ summary: 'Khách chi tiêu cao hơn mức trung bình' })
  getTopCustomerReport(
    @CurrentUser() user: IJwtPayload,
    @Query() query: GetReportDto,
  ) {
    return this.reportService.getTopCustomerReport(user, query);
  }
}
