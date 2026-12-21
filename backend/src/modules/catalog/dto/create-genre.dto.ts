import { ApiProperty } from '@nestjs/swagger';

import { IsNotEmpty, IsString, MaxLength } from 'class-validator';

// Thể loại chỉ có tên nên sửa cũng dùng DTO này
export class CreateGenreDto {
  @ApiProperty({ example: 'Âm nhạc' })
  @IsString()
  @IsNotEmpty()
  @MaxLength(30)
  name: string;
}
