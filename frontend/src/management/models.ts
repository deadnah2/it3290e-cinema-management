import type { Cinema, Genre, Movie, Product, SeatType, TicketType } from '../api';

export type Area = 'admin' | 'manager';
export type Voucher = {
  voucherId: number;
  code: string;
  description: string | null;
  discountType: 'percent' | 'fixed';
  discountValue: number;
  minOrderAmount: number;
  startDate: string;
  endDate: string;
  usageLimit: number | null;
  usedCount: number;
};
export interface Catalog {
  movies: Movie[];
  cinemas: Cinema[];
  genres: Genre[];
  products: (Product & { isActive: boolean })[];
  vouchers: Voucher[];
  ticketTypes: TicketType[];
  seatTypes: SeatType[];
}
export type Collection = keyof Catalog;
export type Entry = Catalog[Collection][number];
export type ScreenFormat = '2D' | '3D' | 'IMAX';
export interface HallSeat {
  seatId: number;
  seatTypeId: number;
  seatNumber: number;
  seatRow: string;
  isActive: boolean;
}
export interface Room {
  roomId: number;
  name: string;
  roomType: ScreenFormat;
  seats: HallSeat[];
}
export interface Employee {
  role: 'manager' | 'staff';
  cinemaId: number;
  employeeId: number;
  fullName: string;
  email: string;
  phone: string | null;
  hiredDate: string;
  isActive: boolean;
}
export interface Venue {
  rooms: Room[];
  cinemaId?: number;
  seatTypes: SeatType[];
  movies: Pick<Movie, 'movieId' | 'title' | 'releaseDate' | 'durationMin'>[];
}
export interface Screening {
  showtimeId: number;
  roomId: number;
  movieId: number;
  startTime: string;
  endTime: string;
  basePrice: number;
  format: ScreenFormat;
  languageVersion: 'subtitle' | 'dubbed';
  status: 'scheduled' | 'cancelled';
  title: string;
  roomName: string;
  ticketCount: number;
}
export interface RevenueDay {
  period: string;
  bookingCount: number;
  productRevenue: number;
  totalRevenue: number;
  ticketCount: number;
  ticketRevenue: number;
}
export interface Occupancy {
  showtimeId: number;
  title: string;
  cinemaName: string;
  roomName: string;
  occupancyRate: number;
  movieId: number;
  startTime: string;
  seatCount: number;
  soldCount: number;
  checkedInCount: number;
}
export interface TopMovie {
  movieId: number;
  title: string;
  ticketCount: number;
  revenue: number;
}

export interface TopProduct {
  productId: number;
  name: string;
  category: string;
  quantity: number;
  amount: number;
}
export interface TicketSales {
  ticketTypeId: number;
  ticketTypeName: string;
  format: ScreenFormat;
  ticketCount: number;
  revenue: number;
}
export interface NoShow {
  movieId: number;
  title: string;
  ticketCount: number;
  noShowCount: number;
  noShowRate: number;
}
export interface PeakHour {
  dayOfWeek: number;
  hour: number;
  ticketCount: number;
}
export interface TopCustomer {
  customerId: number;
  fullName: string;
  phone: string | null;
  bookingCount: number;
  totalSpent: number;
  averageSpent: number;
}
