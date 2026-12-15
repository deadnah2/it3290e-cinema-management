import { registerAs } from '@nestjs/config';

export type TAuthConfig = {
  jwtSecretKey: string;
  accessTokenExpireIn: number;
};

// Thiếu khoá ký token thì dừng ngay lúc khởi động
// Hạn token tính bằng giây, thiếu biến thì 2 giờ
export default registerAs<TAuthConfig>('auth', () => {
  if (!process.env.JWT_SECRET_KEY) {
    throw new Error('Thiếu JWT_SECRET_KEY trong .env');
  }

  return {
    jwtSecretKey: process.env.JWT_SECRET_KEY,
    accessTokenExpireIn:
      parseInt(process.env.ACCESS_TOKEN_EXPIRE_IN ?? '', 10) || 7200,
  };
});
