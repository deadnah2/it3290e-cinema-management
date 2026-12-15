import { Injectable } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';

import bcrypt from 'bcryptjs';

import {
  CConflictException,
  CUnauthorizedException,
} from '@shared/custom-http-exception';

import { PrismaService } from '@src/prisma/prisma.service';

import { LoginDto } from '../dto/login.dto';
import { RegisterDto } from '../dto/register.dto';
import { StaffLoginDto } from '../dto/staff-login.dto';
import { IJwtPayload } from '../interfaces/jwt-payload.interface';

@Injectable()
export class AuthService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly jwtService: JwtService,
  ) {}

  // Đăng ký xong trả token luôn, khách khỏi phải đăng nhập lại
  async register(dto: RegisterDto) {
    const existing = await this.prisma.customer.findFirst({
      where: { OR: [{ email: dto.email }, { phone: dto.phone }] },
    });
    if (existing) {
      throw new CConflictException(
        AuthService.name,
        existing.email === dto.email
          ? 'Email đã được dùng'
          : 'Số điện thoại đã được dùng',
      );
    }

    const customer = await this.prisma.customer.create({
      data: {
        fullName: dto.fullName,
        email: dto.email,
        phone: dto.phone,
        passwordHash: await bcrypt.hash(dto.password, 10),
        dob: dto.dob ? new Date(dto.dob) : null,
        gender: dto.gender ?? null,
      },
    });

    return this.signToken({
      sub: customer.customerId,
      role: 'customer',
      cinemaId: null,
    });
  }

  async login(dto: LoginDto) {
    const customer = await this.prisma.customer.findFirst({
      where: {
        OR: [{ email: dto.emailOrPhone }, { phone: dto.emailOrPhone }],
      },
    });
    if (
      !customer ||
      !(await bcrypt.compare(dto.password, customer.passwordHash))
    ) {
      throw new CUnauthorizedException(
        AuthService.name,
        'Sai tài khoản hoặc mật khẩu',
      );
    }

    return this.signToken({
      sub: customer.customerId,
      role: 'customer',
      cinemaId: null,
    });
  }

  // Kiểm mật khẩu trước rồi mới báo đã nghỉ, để người đoán mò không biết email nào có thật
  async staffLogin(dto: StaffLoginDto) {
    const employee = await this.prisma.employee.findUnique({
      where: { email: dto.email },
    });
    if (
      !employee ||
      !(await bcrypt.compare(dto.password, employee.passwordHash))
    ) {
      throw new CUnauthorizedException(
        AuthService.name,
        'Sai email hoặc mật khẩu',
      );
    }
    if (!employee.isActive) {
      throw new CUnauthorizedException(
        AuthService.name,
        'Nhân viên đã nghỉ việc',
      );
    }

    return this.signToken({
      sub: employee.employeeId,
      role: employee.role,
      cinemaId: employee.cinemaId,
    });
  }

  async getMe(user: IJwtPayload) {
    if (user.role === 'customer') {
      const customer = await this.prisma.customer.findUniqueOrThrow({
        where: { customerId: user.sub },
        select: {
          customerId: true,
          fullName: true,
          email: true,
          phone: true,
          dob: true,
          gender: true,
          loyaltyPoints: true,
        },
      });

      return { role: user.role, ...customer };
    }

    return this.prisma.employee.findUniqueOrThrow({
      where: { employeeId: user.sub },
      select: {
        employeeId: true,
        fullName: true,
        email: true,
        phone: true,
        role: true,
        cinema: { select: { cinemaId: true, name: true } },
      },
    });
  }

  private signToken(payload: IJwtPayload) {
    return { accessToken: this.jwtService.sign(payload) };
  }
}
