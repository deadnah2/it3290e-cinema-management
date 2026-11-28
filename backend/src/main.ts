import { ValidationPipe } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { NestFactory } from '@nestjs/core';
import { NestExpressApplication } from '@nestjs/platform-express';
import { DocumentBuilder, SwaggerModule } from '@nestjs/swagger';

import { ValidationError } from 'class-validator';

import { TAppConfig } from '@configs/app.config';

import { CBadRequestException } from '@shared/custom-http-exception';
import { extractErrorMessages } from '@shared/helpers/extractErrorMessages.helper';

import { AppModule } from './app.module';
import { GlobalExceptionsFilter } from './filters/global-exception.filter';
import { CLogger } from './logger/custom-logger';

declare global {
  interface BigInt {
    toJSON(): number;
  }
}

// COUNT, SUM của PostgreSQL về tới JS là BigInt, JSON.stringify không tự đổi được
BigInt.prototype.toJSON = function (this: bigint) {
  return Number(this);
};

// Promise lỗi mà thiếu .catch thì Node dừng tiến trình, ở đây chỉ log lại
process.on('unhandledRejection', (reason) => {
  CLogger.error(
    'Unhandled Promise Rejection',
    reason instanceof Error ? reason.stack : String(reason),
    'UnhandledRejection',
  );
});

async function bootstrap() {
  // Frontend React chạy ở cổng khác nên cần CORS
  const app = await NestFactory.create<NestExpressApplication>(AppModule, {
    cors: true,
    logger: CLogger,
  });

  const configService = app.get(ConfigService);
  const { host, port, apiPrefix, swaggerPrefix } =
    configService.getOrThrow<TAppConfig>('app');

  app.setGlobalPrefix(apiPrefix);
  app.useGlobalPipes(
    new ValidationPipe({
      whitelist: true,
      transform: true,
      exceptionFactory: (errors: ValidationError[]) =>
        new CBadRequestException(
          'class-validate',
          extractErrorMessages(errors).toString(),
        ),
    }),
  );
  app.useGlobalFilters(new GlobalExceptionsFilter());
  app.enableShutdownHooks();

  if (swaggerPrefix) {
    const document = SwaggerModule.createDocument(
      app,
      new DocumentBuilder()
        .setTitle('Cinema Management System')
        .setDescription('API quản lý chuỗi rạp chiếu phim, đồ án IT3290E')
        .setVersion('0.1.0')
        .addBearerAuth()
        .build(),
    );
    SwaggerModule.setup(swaggerPrefix, app, document);
  }

  await app.listen(port, host, () => {
    CLogger.log(`Server is running on http://${host}:${port}`, 'Bootstrap');
    if (swaggerPrefix) {
      CLogger.log(
        `Swagger: http://${host}:${port}/${swaggerPrefix}`,
        'Bootstrap',
      );
    }
  });
}

void bootstrap();
