import { SetMetadata } from '@nestjs/common';

import { IJwtPayload } from '@modules/auth/interfaces/jwt-payload.interface';

// Route chỉ cho các vai trò này gọi, JwtAuthGuard so với role trong token
export const ROLES_KEY = 'roles';
export const Roles = (...roles: IJwtPayload['role'][]) =>
  SetMetadata(ROLES_KEY, roles);
