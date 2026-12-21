import type { Cinema, Genre, Movie, Product, SeatType, TicketType } from '../api';

export type Area = 'admin' | 'manager';
export type Film = Omit<Movie, 'genres'> & { movieGenres: { genreId: number }[]; _count: { showtimes: number } };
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
  _count: { bookings: number };
};
export interface Catalog {
  movies: Film[];
  cinemas: (Cinema & { _count: { rooms: number; employees: number } })[];
  genres: (Genre & { _count: { movieGenres: number } })[];
  products: (Product & { isActive: boolean })[];
  vouchers: Voucher[];
  ticketTypes: TicketType[];
  seatTypes: (SeatType & { _count: { seats: number } })[];
}
export type Collection = keyof Catalog;
export type Entry = Catalog[Collection][number];
export const formats = { F2D: '2D', F3D: '3D', IMAX: 'IMAX' };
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
  roomType: keyof typeof formats;
  seats: HallSeat[];
}
export interface Employee {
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
  staff: Employee[];
  seatTypes: SeatType[];
  movies: Pick<Film, 'movieId' | 'title' | 'releaseDate' | 'durationMin'>[];
}
export interface Screening {
  showtimeId: number;
  roomId: number;
  movieId: number;
  startTime: string;
  endTime: string;
  basePrice: number;
  format: keyof typeof formats;
  languageVersion: 'subtitle' | 'dubbed';
  status: 'scheduled' | 'cancelled';
  movie: { title: string };
  room: { name: string };
  _count: { bookings: number };
}
export interface ReportRow {
  day: string;
  cinemaId: number;
  cinema: string;
  movieId: number;
  title: string;
  screenings: number;
  capacity: number;
  sold: number;
  admitted: number;
  revenue: number;
}
