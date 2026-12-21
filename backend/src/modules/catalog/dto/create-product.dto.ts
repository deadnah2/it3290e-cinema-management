import { ApiProperty } from '@nestjs/swagger';

import { ProductCategory } from '@prisma/client';
import {
  IsEnum,
  IsInt,
  IsNotEmpty,
  IsString,
  MaxLength,
  Min,
} from 'class-validator';

export class CreateProductDto {
  @ApiProperty({ example: 'Bắp caramel' })
  @IsString()
  @IsNotEmpty()
  @MaxLength(100)
  name: string;

  @ApiProperty({ enum: ProductCategory, example: ProductCategory.food })
  @IsEnum(ProductCategory)
  category: ProductCategory;

  @ApiProperty({ example: 50000 })
  @IsInt()
  @Min(1)
  price: number;
}
