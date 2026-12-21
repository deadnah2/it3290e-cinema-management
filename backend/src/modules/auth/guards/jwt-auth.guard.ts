import { CanActivate, ExecutionContext, Injectable } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { JwtService } from '@nestjs/jwt';

import { Request } from 'express';

import {
  CForbiddenException,
  CUnauthorizedException,
} from '@shared/custom-http-exception';

import { IS_PUBLIC_KEY } from '@src/decorators/is-public.decorator';
import { ROLES_KEY } from '@src/decorators/roles.decorator';
import { PrismaService } from '@src/prisma/prisma.service';

import { IJwtPayload } from '../interfaces/jwt-payload.interface';

// Kiểm token Bearer rồi gắn payload vào request.user, route gắn @IsPublic() thì cho qua
// Route gắn @Roles() thì role trong token phải nằm trong danh sách
@Injectable()
export class JwtAuthGuard implements CanActivate {
  constructor(
    private readonly reflector: Reflector,
    private readonly jwtService: JwtService,
    private readonly prisma: PrismaService,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const isPublic = this.reflector.getAllAndOverride<boolean>(IS_PUBLIC_KEY, [
      context.getHandler(),
      context.getClass(),
    ]);
    if (isPublic) {
      return true;
    }

    const request = context
      .switchToHttp()
      .getRequest<Request & { user: IJwtPayload }>();
    const [type, token] = request.headers.authorization?.split(' ') ?? [];
    if (type !== 'Bearer' || !token) {
      throw new CUnauthorizedException(JwtAuthGuard.name, 'Chưa đăng nhập');
    }

    try {
      // Kiểm chữ ký bằng JWT_SECRET_KEY và kiểm hạn, sai thì ném lỗi
      request.user = await this.jwtService.verifyAsync<IJwtPayload>(token);
    } catch {
      throw new CUnauthorizedException(
        JwtAuthGuard.name,
        'Token sai hoặc đã hết hạn',
      );
    }

    // Token ghi vai trò, rạp lúc đăng nhập; nghỉ việc, đổi vai trò, chuyển rạp thì token cũ hết dùng
    if (request.user.role !== 'customer') {
      const employee = await this.prisma.employee.findUnique({
        where: { employeeId: request.user.sub },
        select: { isActive: true, role: true, cinemaId: true },
      });
      if (!employee?.isActive) {
        throw new CUnauthorizedException(
          JwtAuthGuard.name,
          'Nhân viên đã nghỉ việc',
        );
      }
      if (
        employee.role !== request.user.role ||
        employee.cinemaId !== request.user.cinemaId
      ) {
        throw new CUnauthorizedException(
          JwtAuthGuard.name,
          'Phiên đăng nhập đã cũ, hãy đăng nhập lại',
        );
      }
    }

    const roles = this.reflector.getAllAndOverride<IJwtPayload['role'][]>(
      ROLES_KEY,
      [context.getHandler(), context.getClass()],
    );
    if (roles && !roles.includes(request.user.role)) {
      throw new CForbiddenException(
        JwtAuthGuard.name,
        'Không có quyền dùng chức năng này',
      );
    }

    return true;
  }
}
