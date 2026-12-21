import { ApiPropertyOptional } from '@nestjs/swagger';

import { IsBoolean, IsInt, IsOptional } from 'class-validator';

export class UpdateSeatDto {
  @ApiPropertyOptional({
    example: 3,
    description: 'Đổi sang hoặc từ ghế đôi thì áp cho cả cặp',
  })
  @IsOptional()
  @IsInt()
  seatTypeId?: number;

  @ApiPropertyOptional({
    example: false,
    description: 'false là ghế hỏng, không bán được',
  })
  @IsOptional()
  @IsBoolean()
  isActive?: boolean;
}
