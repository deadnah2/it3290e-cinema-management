import { ExecutionContext, createParamDecorator } from '@nestjs/common';

import { IJwtPayload } from '@modules/auth/interfaces/jwt-payload.interface';

// Payload của token mà JwtAuthGuard đã gắn vào request
export const CurrentUser = createParamDecorator(
  (_data: unknown, context: ExecutionContext): IJwtPayload =>
    context.switchToHttp().getRequest<{ user: IJwtPayload }>().user,
);
