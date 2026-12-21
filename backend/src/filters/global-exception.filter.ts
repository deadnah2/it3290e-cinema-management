import {
  ArgumentsHost,
  Catch,
  ExceptionFilter,
  HttpException,
  HttpStatus,
  Logger,
} from '@nestjs/common';

import { Prisma } from '@prisma/client';
import { Request, Response } from 'express';

import { ApiResponseCode } from '@shared/constants/api-response-code.constant';
import { CHttpException } from '@shared/custom-http-exception';
import { TransformResponse } from '@shared/response';

type TReply = { status: number; code: number };
type TDbError = { reply?: TReply; message?: string };

// Lỗi Nest tự sinh (sai đường dẫn, sai tham số) không mang mã riêng, nên suy từ HTTP status
const CODE_BY_STATUS: Partial<Record<number, number>> = {
  [HttpStatus.BAD_REQUEST]: ApiResponseCode.BAD_REQUEST,
  [HttpStatus.UNAUTHORIZED]: ApiResponseCode.UNAUTHORIZED,
  [HttpStatus.FORBIDDEN]: ApiResponseCode.FORBIDDEN,
  [HttpStatus.NOT_FOUND]: ApiResponseCode.NOT_FOUND,
};

const BAD_REQUEST: TReply = {
  status: HttpStatus.BAD_REQUEST,
  code: ApiResponseCode.BAD_REQUEST,
};
const CONFLICT: TReply = {
  status: HttpStatus.CONFLICT,
  code: ApiResponseCode.CONFLICT,
};
const NOT_FOUND: TReply = {
  status: HttpStatus.NOT_FOUND,
  code: ApiResponseCode.NOT_FOUND,
};
const FORBIDDEN: TReply = {
  status: HttpStatus.FORBIDDEN,
  code: ApiResponseCode.FORBIDDEN,
};

// Lỗi do ràng buộc, trigger, function của CSDL, theo SQLSTATE của PostgreSQL
const DB_ERROR_REPLY: Record<string, TReply> = {
  '23505': CONFLICT, // trùng UNIQUE
  '23503': CONFLICT, // vướng khóa ngoại
  '23514': BAD_REQUEST, // sai CHECK
  P0001: BAD_REQUEST, // RAISE EXCEPTION trong trigger, function
};

// Mã RAISE theo cùng quy ước với lỗi service ném ra: không có 404, rạp khác 403, đã đổi trạng thái 409
const RAISE_REPLY: Partial<Record<string, TReply>> = {
  TICKET_NOT_FOUND: NOT_FOUND,
  SHOWTIME_NOT_FOUND: NOT_FOUND,
  WRONG_CINEMA: FORBIDDEN,
  BOOKING_EXPIRED: CONFLICT,
  BOOKING_NOT_PENDING: CONFLICT,
  SHOWTIME_CANCELLED: CONFLICT,
  ALREADY_CHECKED_IN: CONFLICT,
  SHOWTIME_OVERLAP: CONFLICT,
  SHOWTIME_HAS_TICKETS: CONFLICT,
  ALREADY_CANCELLED: CONFLICT,
  SHOWTIME_ENDED: CONFLICT,
};

// Câu báo tiếng Việt cho CHECK mà dữ liệu gửi lên chạm tới được, CHECK khác giữ câu gốc của PostgreSQL
const CHECK_MESSAGE: Partial<Record<string, string>> = {
  voucher_value_chk: 'Giảm theo phần trăm tối đa 100',
  voucher_dates_chk: 'Ngày kết thúc phải sau ngày bắt đầu',
};
const CHECK_NAME = /check constraint "(\w+)"/;

// Câu RAISE có dạng "MÃ_LỖI: câu báo", mã không có trong RAISE_REPLY thì theo SQLSTATE
const buildDbError = (sqlState: string, message: string): TDbError => ({
  reply: RAISE_REPLY[message.split(':')[0]] ?? DB_ERROR_REPLY[sqlState],
  message: CHECK_MESSAGE[CHECK_NAME.exec(message)?.[1] ?? ''] ?? message,
});

// Lỗi CHECK, RAISE khi gọi qua model không có mã Prisma, SQLSTATE chỉ nằm trong câu báo của engine
const POSTGRES_ERROR =
  /PostgresError \{ code: "(\w{5})", message: "((?:[^"\\]|\\.)*)"/;

// Câu báo của Prisma kèm đường dẫn file và đoạn code nơi gọi, nên tự ghép câu trả cho client
const readDbError = (
  exception:
    | Prisma.PrismaClientKnownRequestError
    | Prisma.PrismaClientUnknownRequestError,
): TDbError => {
  if (exception instanceof Prisma.PrismaClientUnknownRequestError) {
    const match = POSTGRES_ERROR.exec(exception.message);
    if (!match) return {};
    return buildDbError(match[1], match[2].replace(/\\"/g, '"'));
  }

  const meta = exception.meta ?? {};
  switch (exception.code) {
    case 'P2002':
      return {
        reply: CONFLICT,
        message: `Trùng dữ liệu: ${String(meta.target)}`,
      };
    case 'P2003':
      return {
        reply: CONFLICT,
        message: `Vướng khóa ngoại: ${String(meta.constraint)}`,
      };
    case 'P2025':
      return { reply: NOT_FOUND, message: 'Không tìm thấy dữ liệu' };
    // Lỗi từ lệnh SQL thuần, SQLSTATE ở meta.code
    case 'P2010':
      return buildDbError(
        String(meta.code),
        String(meta.message)
          .replace(/^ERROR: /, '')
          .split('\n')[0],
      );
    default:
      return {};
  }
};

const isDbError = (
  exception: unknown,
): exception is
  | Prisma.PrismaClientKnownRequestError
  | Prisma.PrismaClientUnknownRequestError =>
  exception instanceof Prisma.PrismaClientKnownRequestError ||
  exception instanceof Prisma.PrismaClientUnknownRequestError;

const handleReply = (
  res: Response,
  exception: HttpException | CHttpException | Error,
): void => {
  const responseBody = TransformResponse.internalServerError(
    'Internal Server Error',
  );

  let statusCode = HttpStatus.INTERNAL_SERVER_ERROR;

  if (exception instanceof CHttpException) {
    statusCode = exception.status;

    responseBody.message = exception.message;
    responseBody.code = exception.code;
  } else if (exception instanceof HttpException) {
    statusCode = exception.getStatus();

    responseBody.message = exception.message;
    responseBody.code =
      CODE_BY_STATUS[statusCode] ?? ApiResponseCode.INTERNAL_SERVER_ERROR;
  } else if (isDbError(exception)) {
    const { reply, message } = readDbError(exception);
    if (reply) {
      statusCode = reply.status;

      responseBody.message = message ?? null;
      responseBody.code = reply.code;
    }
  } else if (exception instanceof Error) {
    responseBody.message = exception.message;
  }

  res.status(statusCode).send(responseBody);
};

const handleMessage = (
  exception: HttpException | CHttpException | Error,
  logger: Logger,
  request: Request,
): void => {
  if (isDbError(exception)) {
    const { reply, message } = readDbError(exception);
    if (reply) {
      logger.warn(`${request.method} ${request.url}: ${message}`);
      return;
    }
  }

  let message = 'Internal Server Error';
  let context = GlobalExceptionsFilter.name;
  let stack: unknown = '';

  if (exception instanceof CHttpException) {
    message = exception.message || message;
    context = exception.context || context;
    stack = exception.detail;
  } else if (exception instanceof HttpException) {
    message = JSON.stringify(exception.getResponse());
    stack = exception.stack;
  } else if (exception instanceof Error) {
    message = exception.message;
    stack = exception.stack;
  }

  logger.error(message, stack, context);
};

@Catch()
export class GlobalExceptionsFilter implements ExceptionFilter {
  private readonly logger = new Logger(GlobalExceptionsFilter.name);

  catch(
    exception: HttpException | CHttpException | Error,
    host: ArgumentsHost,
  ): void {
    const ctx = host.switchToHttp();
    handleMessage(exception, this.logger, ctx.getRequest<Request>());
    handleReply(ctx.getResponse<Response>(), exception);
  }
}
