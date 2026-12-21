export interface Genre { genreId: number; name: string }
export interface Movie {
  movieId: number;
  nextShowtime?: string | null;
  title: string;
  posterUrl: string | null;
  ageRating: string;
  genres: Genre[];
  durationMin: number;
  releaseDate: string;
  description: string | null;
  trailerUrl: string | null;
  language: string | null;
  director: string | null;
}
export interface Cinema { cinemaId: number; name: string; address: string; city: string; hotline: string | null }
export interface Showtime {
  showtimeId: number;
  startTime: string;
  endTime: string;
  format: string;
  languageVersion: 'subtitle' | 'dubbed';
  basePrice: number;
  roomName: string;
  movie: Pick<Movie, 'movieId' | 'title' | 'ageRating' | 'posterUrl'>;
}
export type Schedule = Pick<Cinema, 'cinemaId' | 'name' | 'address'> & { showtimes: Showtime[] };
export interface Seat {
  seatId: number;
  seatRow: string;
  seatNumber: number;
  seatType: string;
  surcharge: number;
  isCouple: boolean;
  status: 'available' | 'held' | 'sold' | 'inactive';
}
export interface SeatType { seatTypeId: number; name: string; surcharge: number; isCouple: boolean }
export interface TicketType { ticketTypeId: number; name: string; discount: number; description: string | null }
export interface Product { productId: number; name: string; price: number; category: string }
type Contact = { fullName: string; email: string; phone: string | null };
export type User = Contact & (
  { role: 'customer'; customerId: number; loyaltyPoints: number; dob: string | null; gender: string | null }
  | { role: 'staff' | 'manager' | 'admin'; employeeId: number; cinema: Pick<Cinema, 'cinemaId' | 'name'> | null }
);
export interface Hold {
  bookingId: number;
  bookingCode: string;
  subtotal: number;
  holdExpiresAt: string;
  tickets: { seatId: number; ticketTypeId: number; price: number }[];
  bookingProducts: { productId: number; quantity: number; unitPrice: number }[];
}
export type Quote = {
  ticketAmount: number; productAmount: number; discountAmount: number;
  pointsUsed: number; totalAmount: number; pointsEarned: number; voucherId: number | null;
};
export type PaymentMethod = 'card' | 'cash' | 'e_wallet';
export interface BookingRow {
  checkedInCount: number;
  bookingCode: string; status: 'paid' | 'cancelled'; title: string; posterUrl: string | null;
  cinemaName: string; roomName: string; totalAmount: number; ticketCount: number; startTime: string; createdAt: string;
}
export interface Order {
  bookingCode: string;
  holdExpiresAt?: string;
  status: 'paid' | 'cancelled' | 'pending';
  totalAmount: number;
  discountAmount: number;
  pointsUsed: number;
  pointsEarned: number;
  voucher: { code: string } | null;
  showtime: {
    status: 'scheduled' | 'cancelled';
    startTime: string;
    movie: Pick<Movie, 'title' | 'posterUrl' | 'ageRating'>;
    room: { name: string; cinema: Pick<Cinema, 'name' | 'address'> };
  };
  tickets: {
    ticketCode: string; price: number; checkedInAt: string | null;
    seat: Pick<Seat, 'seatRow' | 'seatNumber'>; ticketType: Pick<TicketType, 'name'>;
  }[];
  bookingProducts: { quantity: number; unitPrice: number; product: Pick<Product, 'name'> }[];
  payments: { amount: number; method: PaymentMethod; status: string; paidAt: string | null; refundedAt: string | null }[];
}
export interface Pickup {
  bookingCode: string; title: string; ageRating: string;
  cinemaName: string; roomName: string; startTime: string;
  tickets: { ticketCode: string; seatRow: string; seatNumber: number; ticketType: string; price: number }[];
}
export interface Admission { title: string; roomName: string; seatLabel: string; ticketType: string; startTime: string }

const base = (import.meta.env?.VITE_API_BASE_URL || '/api').replace(/\/$/, '');
export class ApiError extends Error {
  readonly status: number;
  readonly identifier: string;

  constructor(status: number, identifier: string, message: string) {
    super(message);
    this.status = status;
    this.identifier = identifier;
  }
}

const businessMessages: Record<string, string> = {
  SHOWTIME_OVERLAP: 'This room is already booked. Allow 15 minutes for cleaning after each film.',
  BEFORE_RELEASE: 'Choose a date on or after the film’s release.',
  FORMAT_NOT_SUPPORTED: 'This room does not support that format.',
  SHOWTIME_HAS_TICKETS: 'This screening has reservations. Its time, movie, format and room are locked.',
  ALREADY_CANCELLED: 'This screening has already been cancelled.',
  SHOWTIME_ENDED: 'This screening has ended.',
  PAST_SHOW: 'Choose a start time in the future.',
  SEAT_IN_USE: 'There are active tickets for this seat or pair. Resolve them before editing.',
  ROOM_IN_USE: 'This room has upcoming or active screenings. Its format is locked.',
  NO_PAIR: 'The last seat on this row has no partner.',
  TYPE_IN_USE: 'You cannot change pairing for a seat type in use.',
  VOUCHER_RANGE: 'Check the discount and the start and end dates.',
  VOUCHER_LIMIT: 'The limit cannot be lower than the number of redemptions.',
  VOUCHER_INVALID: 'This promo code is invalid or unavailable.',
  VOUCHER_MIN_ORDER: 'The booking total is below the minimum for this promo code.',
  VOUCHER_USED_UP: 'This promo code has reached its usage limit.',
  POINTS_INVALID: 'Enter a whole number of points, 0 or higher.',
  POINTS_NOT_ALLOWED: 'Points can only be redeemed online.',
  POINTS_NOT_ENOUGH: 'You don’t have enough points.',
  POINTS_EXCEED_TOTAL: 'The points you entered exceed the remaining balance.',
  BOOKING_EXPIRED: 'Your seat hold expired.',
  BOOKING_NOT_PENDING: 'This booking has already been paid.',
  SHOWTIME_CANCELLED: 'This screening has been cancelled.',
  SHOWTIME_CLOSED: 'This screening is no longer open for booking.',
  SEAT_INACTIVE: 'A selected seat is out of service.',
  TICKET_NOT_FOUND: 'Check the ticket code and try again.',
  WRONG_CINEMA: 'This ticket belongs to a different cinema.',
  NOT_PAID: 'This booking has not been paid.',
  EMPLOYEE_INACTIVE: 'This employee account is inactive.',
};

function responseMessage(status: number, identifier: string, message: string) {
  const time = message.match(/\d{1,2}:\d{2}\s+\d{1,2}\/\d{1,2}/)?.[0];
  if (identifier === 'TOO_EARLY') return time ? 'Check-in opens at ' + time + '.' : 'Check-in has not opened yet.';
  if (identifier === 'TOO_LATE') return time ? 'Check-in closed at ' + time + '.' : 'Check-in has closed.';
  if (identifier === 'ALREADY_CHECKED_IN') return time ? 'This ticket was checked in at ' + time + '.' : 'This ticket has already been used.';
  const known = businessMessages[identifier];
  if (known) return known;
  if (/Vướng khóa ngoại/i.test(message)) return 'This record is still in use. Remove its references first.';
  if (/Trùng dữ liệu/i.test(message)) return 'Another record already uses these details.';
  if (/đã nghỉ việc/i.test(message)) return 'This employee account is inactive.';
  if (/sai .+ hoặc mật khẩu/i.test(message)) return 'Your sign-in details are incorrect.';
  if (/email đã được dùng/i.test(message)) return 'This email is already registered.';
  if (/số điện thoại đã được dùng/i.test(message)) return 'This phone number is already registered.';
  if (/không có thành viên/i.test(message)) return 'No member matches this number. Check it or leave it blank.';
  if (/đã in hết/i.test(message)) return 'These tickets have already been printed. Visit the counter for a replacement.';
  if (/không lấy vé được|không in vé được/i.test(message)) return 'Tickets can only be printed for a paid booking.';
  if (/vé đã vào cửa/i.test(message)) return 'This ticket has been checked in and cannot be reprinted.';
  if (/ghế vừa có người đặt/i.test(message)) return 'Someone else booked a selected seat. Review the updated seat map.';
  if (status === 400) return 'Check your entries and try again.';
  if (status === 401) return 'Please sign in to continue.';
  if (status === 403) return 'Your account cannot perform this action at this cinema.';
  if (status === 404) return 'This item could not be found.';
  if (status === 409) return 'This action conflicts with the current booking. Check the details and try again.';
  return 'The cinema server couldn’t process this request. Try again.';
}

export type RequestOptions = { body?: object; method?: 'DELETE'; signal?: AbortSignal };
export async function request<T>(path: string, options: RequestOptions & { token?: string } = {}): Promise<T> {
  let response: Response;
  try {
    response = await fetch(base + path, {
      method: options.method ?? (options.body === undefined ? 'GET' : 'POST'),
      headers: {
        Accept: 'application/json',
        ...(options.body === undefined ? {} : { 'Content-Type': 'application/json' }),
        ...(options.token ? { Authorization: 'Bearer ' + options.token } : {}),
      },
      body: options.body === undefined ? undefined : JSON.stringify(options.body),
      signal: options.signal,
      cache: 'no-store',
    });
  } catch (error) {
    if (options.signal?.aborted) throw error;
    throw new ApiError(0, '', 'Can’t reach the cinema server. Try again.');
  }
  const result = await response.json().catch(() => null) as { code: number; message: string; data: T } | null;
  if (response.ok && result?.code === 0) return result.data;
  const raw = typeof result?.message === 'string' ? result.message : '';
  const prefix = /^([A-Z][A-Z_]+):\s*/.exec(raw);
  const message = prefix ? raw.slice(prefix[0].length) : raw;
  const identifier = prefix?.[1] ?? '';
  throw new ApiError(response.status, identifier, responseMessage(response.status, identifier, message));
}

export function query(values: Record<string, string | number | undefined>) {
  const params = new URLSearchParams();
  for (const [key, value] of Object.entries(values)) {
    if (value !== undefined && value !== '') params.set(key, String(value));
  }
  return params.size ? '?' + params.toString() : '';
}

export const errorText = (error: unknown) => error instanceof ApiError
  ? error.message : 'Something went wrong. Try again.';
