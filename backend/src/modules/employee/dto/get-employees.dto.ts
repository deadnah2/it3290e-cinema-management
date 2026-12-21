import { ApiPropertyOptional } from '@nestjs/swagger';

import { Type } from 'class-transformer';
import { IsInt, IsOptional } from 'class-validator';

export class GetEmployeesDto {
  @ApiPropertyOptional({
    example: 1,
    description: 'Chỉ admin dùng, quản lý luôn xem rạp mình',
  })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  cinemaId?: number;
}
