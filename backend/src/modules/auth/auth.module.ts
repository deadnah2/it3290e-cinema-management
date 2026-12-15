import { Global, Module } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { JwtModule } from '@nestjs/jwt';

import { TAuthConfig } from '@configs/auth.config';

import { PrismaModule } from '@src/prisma/prisma.module';

import { AuthController } from './controllers/auth.controller';
import { AuthService } from './services/auth.service';

@Global()
@Module({
  imports: [
    PrismaModule,
    JwtModule.registerAsync({
      inject: [ConfigService],
      useFactory: (configService: ConfigService) => {
        const { jwtSecretKey, accessTokenExpireIn } =
          configService.getOrThrow<TAuthConfig>('auth');

        return {
          secret: jwtSecretKey,
          signOptions: { expiresIn: accessTokenExpireIn },
        };
      },
    }),
  ],
  controllers: [AuthController],
  providers: [AuthService],
  exports: [JwtModule],
})
export class AuthModule {}
