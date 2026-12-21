import { Injectable } from '@nestjs/common';

import bcrypt from 'bcryptjs';

import {
  CBadRequestException,
  CForbiddenException,
} from '@shared/custom-http-exception';

import { IJwtPayload } from '@modules/auth/interfaces/jwt-payload.interface';

import { PrismaService } from '@src/prisma/prisma.service';

import { CreateEmployeeDto } from '../dto/create-employee.dto';
import { GetEmployeesDto } from '../dto/get-employees.dto';
import { UpdateEmployeeDto } from '../dto/update-employee.dto';

// Không bao giờ trả password_hash
const EMPLOYEE_FIELDS = {
  employeeId: true,
  cinemaId: true,
  fullName: true,
  email: true,
  phone: true,
  role: true,
  hiredDate: true,
  isActive: true,
} as const;

@Injectable()
export class EmployeeService {
  constructor(private readonly prisma: PrismaService) {}

  // Quản lý thấy nhân viên rạp mình; admin thấy quản lý và nhân viên mọi rạp, lọc được theo cinemaId
  getListEmployee(user: IJwtPayload, query: GetEmployeesDto) {
    return this.prisma.employee.findMany({
      where:
        user.role === 'admin'
          ? { role: { not: 'admin' }, cinemaId: query.cinemaId }
          : { role: 'staff', cinemaId: user.cinemaId },
      select: EMPLOYEE_FIELDS,
      orderBy: [{ cinemaId: 'asc' }, { role: 'asc' }, { employeeId: 'asc' }],
    });
  }

  // Quản lý chỉ tạo nhân viên cho rạp mình; admin tạo quản lý hoặc nhân viên cho một rạp
  // Email trùng thì UNIQUE báo P2002, bộ lọc lỗi trả 409
  async createEmployee(user: IJwtPayload, dto: CreateEmployeeDto) {
    const role = dto.role ?? 'staff';
    if (user.role !== 'admin' && role !== 'staff') {
      throw new CForbiddenException(
        EmployeeService.name,
        'Quản lý chỉ tạo được tài khoản nhân viên',
      );
    }
    const cinemaId = user.role === 'admin' ? dto.cinemaId : user.cinemaId;
    if (!cinemaId) {
      throw new CBadRequestException(
        EmployeeService.name,
        'Admin phải gửi cinemaId',
      );
    }
    await this.prisma.cinema.findUniqueOrThrow({ where: { cinemaId } });
    // Không gửi ngày vào làm thì lấy hôm nay theo giờ Việt Nam
    const hiredDate =
      dto.hiredDate ??
      new Date(Date.now() + 7 * 60 * 60 * 1000).toISOString().slice(0, 10);

    return this.prisma.employee.create({
      data: {
        cinemaId,
        role,
        fullName: dto.fullName,
        email: dto.email,
        phone: dto.phone,
        passwordHash: await bcrypt.hash(dto.password, 10),
        hiredDate: new Date(hiredDate),
      },
      select: EMPLOYEE_FIELDS,
    });
  }

  // Quản lý chỉ sửa nhân viên rạp mình; admin sửa quản lý, nhân viên mọi rạp, đổi được vai trò và chuyển rạp
  // Tài khoản admin không sửa qua đây
  async updateEmployee(
    user: IJwtPayload,
    employeeId: number,
    dto: UpdateEmployeeDto,
  ) {
    const employee = await this.prisma.employee.findUniqueOrThrow({
      where: { employeeId },
    });
    const allowed =
      user.role === 'admin'
        ? employee.role !== 'admin'
        : employee.role === 'staff' && employee.cinemaId === user.cinemaId;
    if (!allowed) {
      throw new CForbiddenException(
        EmployeeService.name,
        user.role === 'admin'
          ? 'Không sửa tài khoản admin qua chức năng này'
          : 'Quản lý chỉ sửa được nhân viên rạp mình',
      );
    }

    // Gửi lại đúng vai trò, rạp đang có (web gửi cả form) thì không tính là đổi
    const changesRole = dto.role !== undefined && dto.role !== employee.role;
    const movesCinema =
      dto.cinemaId !== undefined && dto.cinemaId !== employee.cinemaId;
    if ((changesRole || movesCinema) && user.role !== 'admin') {
      throw new CForbiddenException(
        EmployeeService.name,
        'Chỉ admin đổi được vai trò, rạp của nhân viên',
      );
    }
    if (movesCinema) {
      await this.prisma.cinema.findUniqueOrThrow({
        where: { cinemaId: dto.cinemaId },
      });
    }

    const { password, hiredDate, ...fields } = dto;
    return this.prisma.employee.update({
      where: { employeeId },
      data: {
        ...fields,
        hiredDate: hiredDate && new Date(hiredDate),
        passwordHash: password && (await bcrypt.hash(password, 10)),
      },
      select: EMPLOYEE_FIELDS,
    });
  }
}
