import {
  AgeRating,
  DiscountType,
  LanguageVersion,
  ProductCategory,
  ScreenFormat,
} from '@prisma/client';
import { Transform } from 'class-transformer';
import {
  ArrayNotEmpty,
  ArrayUnique,
  IsArray,
  IsBoolean,
  IsDateString,
  IsEmail,
  IsEnum,
  IsInt,
  IsOptional,
  IsString,
  IsUrl,
  Length,
  Matches,
  Max,
  MaxLength,
  Min,
  MinLength,
} from 'class-validator';

function Text(max: number) {
  return (target: object, key: string) => {
    Transform(({ value }: { value: unknown }) =>
      typeof value === 'string' ? value.trim() : value,
    )(target, key);
    IsString()(target, key);
    Length(1, max)(target, key);
  };
}

function NumberField(min = 0, max = 2147483647) {
  return (target: object, key: string) => {
    IsInt()(target, key);
    Min(min)(target, key);
    Max(max)(target, key);
  };
}

class WriteDto {
  @IsOptional() @NumberField(1) id?: number;
}
export class DayDto {
  @Matches(/^\d{4}-\d{2}-\d{2}$/) @IsDateString({ strict: true }) date: string;
}
export class PeriodDto {
  @Matches(/^\d{4}-\d{2}-\d{2}$/) @IsDateString({ strict: true }) from: string;
  @Matches(/^\d{4}-\d{2}-\d{2}$/) @IsDateString({ strict: true }) to: string;
}
export class FilmDto extends WriteDto {
  @Text(200) title: string;
  @IsEnum(AgeRating) ageRating: AgeRating;
  @NumberField(1, 1440) durationMin: number;
  @Matches(/^\d{4}-\d{2}-\d{2}$/)
  @IsDateString({ strict: true })
  releaseDate: string;
  @IsOptional() @Text(100) director?: string;
  @IsOptional() @Text(30) language?: string;
  @IsOptional() @Text(10000) description?: string;
  @IsOptional()
  @MaxLength(500)
  @IsUrl({ protocols: ['http', 'https'], require_protocol: true })
  posterUrl?: string;
  @IsOptional()
  @MaxLength(500)
  @IsUrl({ protocols: ['http', 'https'], require_protocol: true })
  trailerUrl?: string;
  @IsArray()
  @ArrayUnique()
  @ArrayNotEmpty()
  @IsInt({ each: true })
  @Min(1, { each: true })
  genreIds: number[];
}
export class CinemaDto extends WriteDto {
  @Text(100) name: string;
  @Text(255) address: string;
  @Text(50) city: string;
  @IsOptional() @Matches(/^\+?\d{7,14}$/) hotline?: string;
}
export class GenreDto extends WriteDto {
  @Text(30) name: string;
}
export class SeatTypeDto extends WriteDto {
  @Text(20) name: string;
  @NumberField() surcharge: number;
  @IsBoolean() isCouple: boolean;
}
export class TicketTypeDto extends GenreDto {
  @NumberField() discount: number;
  @IsOptional() @Text(255) description?: string;
}
export class ProductDto extends WriteDto {
  @Text(100) name: string;
  @IsEnum(ProductCategory) category: ProductCategory;
  @NumberField(1) price: number;
  @IsBoolean() isActive: boolean;
}
export class VoucherDto extends WriteDto {
  @Matches(/^[A-Za-z0-9_-]{1,20}$/) code: string;
  @IsOptional() @Text(255) description?: string;
  @IsEnum(DiscountType) discountType: DiscountType;
  @NumberField(1) discountValue: number;
  @NumberField() minOrderAmount: number;
  @IsOptional() @NumberField(1) usageLimit?: number;
  @IsDateString({ strict: true }) startDate: string;
  @IsDateString({ strict: true }) endDate: string;
}
export class ShowtimeDto extends WriteDto {
  @NumberField(1) roomId: number;
  @NumberField(1) movieId: number;
  @IsDateString({ strict: true })
  @Matches(/T.*(?:Z|[+-]\d\d:\d\d)$/)
  startTime: string;
  @IsEnum(ScreenFormat) format: ScreenFormat;
  @IsEnum(LanguageVersion) languageVersion: LanguageVersion;
  @NumberField(1) basePrice: number;
}
export class RoomDto extends WriteDto {
  @Text(20) name: string;
  @IsEnum(ScreenFormat) roomType: ScreenFormat;
  @IsOptional() @NumberField(1, 26) rows?: number;
  @IsOptional() @NumberField(1, 50) columns?: number;
  @IsOptional() @NumberField(1) seatTypeId?: number;
}
export class SeatDto {
  @NumberField(1) seatTypeId: number;
  @IsBoolean() isActive: boolean;
}
export class StaffDto extends WriteDto {
  @Text(100) fullName: string;
  @IsEmail() @MaxLength(100) email: string;
  @IsOptional() @Matches(/^\d{10}$/) phone?: string;
  @IsOptional() @IsString() @MinLength(8) @MaxLength(72) password?: string;
  @Matches(/^\d{4}-\d{2}-\d{2}$/)
  @IsDateString({ strict: true })
  hiredDate: string;
  @IsBoolean() isActive: boolean;
}
