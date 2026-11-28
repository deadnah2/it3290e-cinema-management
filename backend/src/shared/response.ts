import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';

import { ApiResponseCode } from '@shared/constants/api-response-code.constant';

// Khuôn chung của mọi response: { message, code, params, data }
export class TransformResponse<T> {
  @ApiPropertyOptional({ type: 'string' })
  public message: string | null;

  @ApiProperty({ type: 'number' })
  public code: number;

  @ApiPropertyOptional({ type: [String] })
  public params: string[] | null;

  @ApiPropertyOptional({ type: Object })
  public data: T | null;

  public static ok<T>(
    data: T | null,
    message: string | null = 'Ok',
    params: string[] | null = null,
  ): TransformResponse<T> {
    const res = new TransformResponse<T>();
    res.message = message;
    res.code = ApiResponseCode.OK;
    res.params = params;
    res.data = data;

    return res;
  }

  public static internalServerError(message: string): TransformResponse<null> {
    const res = new TransformResponse<null>();
    res.message = message;
    res.code = ApiResponseCode.INTERNAL_SERVER_ERROR;
    res.params = null;
    res.data = null;

    return res;
  }
}
