import { ApiProperty } from '@nestjs/swagger';

import { IsNotEmpty, IsString } from 'class-validator';

export class LoginDto {
  @ApiProperty({
    example: 'an.nguyen@gmail.com',
    description: 'Email hoặc SĐT',
  })
  @IsString()
  @IsNotEmpty()
  emailOrPhone: string;

  @ApiProperty({ example: 'Cinema@123' })
  @IsString()
  @IsNotEmpty()
  password: string;
}
