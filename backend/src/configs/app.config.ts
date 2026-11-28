import { registerAs } from '@nestjs/config';

export type TAppConfig = {
  host: string;
  port: number;
  apiPrefix: string;
  swaggerPrefix?: string;
};

export default registerAs<TAppConfig>('app', () => ({
  host: process.env.HOST || 'localhost',
  port: parseInt(process.env.PORT ?? '', 10) || 3000,
  apiPrefix: process.env.API_PREFIX || 'api',
  swaggerPrefix: process.env.API_SWAGGER_PREFIX,
}));
