import { ApiPropertyOptional, PartialType } from '@nestjs/swagger';

import { IsBoolean, IsOptional } from 'class-validator';

import { CreateEmployeeDto } from './create-employee.dto';

// Chỉ admin đổi role, cinemaId; gửi password là đặt lại mật khẩu
export class UpdateEmployeeDto extends PartialType(CreateEmployeeDto) {
  @ApiPropertyOptional({
    example: false,
    description: 'false là đã nghỉ việc, không đăng nhập và gọi API được nữa',
  })
  @IsOptional()
  @IsBoolean()
  isActive?: boolean;
}
