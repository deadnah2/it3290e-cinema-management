import { Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';

import appConfig from '@configs/app.config';
import authConfig from '@configs/auth.config';

import { AuthModule } from '@modules/auth/auth.module';

import { PrismaModule } from '@src/prisma/prisma.module';

@Module({
  imports: [
    ConfigModule.forRoot({ isGlobal: true, load: [appConfig, authConfig] }),
    PrismaModule,
    AuthModule,
  ],
})
export class AppModule {}
