import {
  Body,
  Controller,
  Get,
  Param,
  ParseIntPipe,
  Patch,
  Post,
  Query,
  UseInterceptors,
} from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';

import { IJwtPayload } from '@modules/auth/interfaces/jwt-payload.interface';

import { CurrentUser } from '@src/decorators/current-user.decorator';
import { JwtAuth } from '@src/decorators/jwt-auth.decorator';
import { Roles } from '@src/decorators/roles.decorator';
import { TransformResponseInterceptor } from '@src/interceptors/transform-response.interceptor';

import { CreateEmployeeDto } from '../dto/create-employee.dto';
import { GetEmployeesDto } from '../dto/get-employees.dto';
import { UpdateEmployeeDto } from '../dto/update-employee.dto';
import { EmployeeService } from '../services/employee.service';

// Quản lý lo nhân viên rạp mình, admin lo quản lý và nhân viên mọi rạp
@Controller('employees')
@ApiTags('Employee')
@ApiBearerAuth()
@JwtAuth()
@Roles('manager', 'admin')
@UseInterceptors(TransformResponseInterceptor)
export class EmployeeController {
  constructor(private readonly employeeService: EmployeeService) {}

  @Get('')
  @ApiOperation({ summary: 'Danh sách tài khoản nhân viên, quản lý' })
  getListEmployee(
    @CurrentUser() user: IJwtPayload,
    @Query() query: GetEmployeesDto,
  ) {
    return this.employeeService.getListEmployee(user, query);
  }

  @Post('')
  @ApiOperation({ summary: 'Tạo tài khoản nhân viên, admin tạo được quản lý' })
  createEmployee(
    @CurrentUser() user: IJwtPayload,
    @Body() body: CreateEmployeeDto,
  ) {
    return this.employeeService.createEmployee(user, body);
  }

  @Patch(':id')
  @ApiOperation({ summary: 'Sửa, cho nghỉ việc, đặt lại mật khẩu' })
  updateEmployee(
    @CurrentUser() user: IJwtPayload,
    @Param('id', ParseIntPipe) id: number,
    @Body() body: UpdateEmployeeDto,
  ) {
    return this.employeeService.updateEmployee(user, id, body);
  }
}
