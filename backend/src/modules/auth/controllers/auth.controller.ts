import {
  Body,
  Controller,
  Get,
  HttpCode,
  HttpStatus,
  Post,
  UseInterceptors,
} from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';

import { CurrentUser } from '@src/decorators/current-user.decorator';
import { IsPublic } from '@src/decorators/is-public.decorator';
import { JwtAuth } from '@src/decorators/jwt-auth.decorator';
import { TransformResponseInterceptor } from '@src/interceptors/transform-response.interceptor';

import { LoginDto } from '../dto/login.dto';
import { RegisterDto } from '../dto/register.dto';
import { StaffLoginDto } from '../dto/staff-login.dto';
import { IJwtPayload } from '../interfaces/jwt-payload.interface';
import { AuthService } from '../services/auth.service';

@Controller('auth')
@ApiTags('Auth')
@ApiBearerAuth()
@JwtAuth()
@UseInterceptors(TransformResponseInterceptor)
export class AuthController {
  constructor(private readonly authService: AuthService) {}

  @Post('register')
  @IsPublic()
  @ApiOperation({ summary: 'Khách đăng ký, trả về token như khi đăng nhập' })
  register(@Body() dto: RegisterDto) {
    return this.authService.register(dto);
  }

  @Post('login')
  @IsPublic()
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Khách đăng nhập bằng email hoặc SĐT' })
  login(@Body() dto: LoginDto) {
    return this.authService.login(dto);
  }

  @Post('staff-login')
  @IsPublic()
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Nhân viên đăng nhập bằng email' })
  staffLogin(@Body() dto: StaffLoginDto) {
    return this.authService.staffLogin(dto);
  }

  @Get('me')
  @ApiOperation({
    summary:
      'Người đang đăng nhập: khách kèm điểm, nhân viên kèm vai trò và rạp',
  })
  getMe(@CurrentUser() user: IJwtPayload) {
    return this.authService.getMe(user);
  }
}
