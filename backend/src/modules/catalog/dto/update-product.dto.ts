import { ApiPropertyOptional, PartialType } from '@nestjs/swagger';

import { IsBoolean, IsOptional } from 'class-validator';

import { CreateProductDto } from './create-product.dto';

export class UpdateProductDto extends PartialType(CreateProductDto) {
  @ApiPropertyOptional({
    example: false,
    description: 'false là ngừng bán, khách không thấy món này nữa',
  })
  @IsOptional()
  @IsBoolean()
  isActive?: boolean;
}
