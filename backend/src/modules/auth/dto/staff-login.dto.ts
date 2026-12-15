import { ApiProperty } from '@nestjs/swagger';

import { IsEmail, IsNotEmpty, IsString } from 'class-validator';

export class StaffLoginDto {
  @ApiProperty({ example: 'manager.bk@cinemax.vn' })
  @IsEmail()
  email: string;

  @ApiProperty({ example: 'Cinema@123' })
  @IsString()
  @IsNotEmpty()
  password: string;
}
