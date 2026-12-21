import { ApiProperty } from '@nestjs/swagger';

import { IsIn } from 'class-validator';

import { GetReportDto } from './get-report.dto';

export class GetRevenueReportDto extends GetReportDto {
  @ApiProperty({ enum: ['day', 'month'], example: 'day' })
  @IsIn(['day', 'month'])
  groupBy: 'day' | 'month';
}
