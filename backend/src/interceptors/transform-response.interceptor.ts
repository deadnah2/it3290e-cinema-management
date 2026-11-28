import {
  CallHandler,
  ExecutionContext,
  Injectable,
  NestInterceptor,
} from '@nestjs/common';

import { Observable, map } from 'rxjs';

import { TransformResponse } from '@shared/response';

// Bọc kết quả của controller vào khuôn { message, code, params, data }
@Injectable()
export class TransformResponseInterceptor<T> implements NestInterceptor<
  T,
  TransformResponse<T>
> {
  intercept(
    _context: ExecutionContext,
    next: CallHandler<T>,
  ): Observable<TransformResponse<T>> {
    return next
      .handle()
      .pipe(
        map((res) =>
          res instanceof TransformResponse
            ? (res as TransformResponse<T>)
            : TransformResponse.ok(res ?? null, 'success'),
        ),
      );
  }
}
