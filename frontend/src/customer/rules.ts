import type { BookingRow, Movie, Order } from '../api';

export const checkInWindow = 30 * 60_000;
export const closesAt = (time: string) => Date.parse(time) + checkInWindow;

export function activeHold(owner: string | undefined, savedOwner: string, expiry: number, now: number) {
  return owner === savedOwner && Number.isFinite(expiry) && expiry > now;
}

export function normalizeTitle(value: string) {
  return value
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replaceAll('đ', 'd');
}

export function ticketState(start: string, used: boolean, now: number) {
  if (used) return 'used';
  if (now > closesAt(start)) return 'expired';
  return 'upcoming';
}

export function bookingState(row: BookingRow, now: number) {
  if (row.status === 'cancelled') return 'cancelled';
  return ticketState(row.startTime, row.ticketCount > 0 && row.checkedInCount === row.ticketCount, now);
}

// The same booking status can result from a refund or the automatic release of unpaid seats.
export function orderState(order: Order, now: number, fallbackExpiry?: string) {
  if (order.showtime.status === 'cancelled') return 'cancelled';
  if (order.status === 'cancelled') {
    return order.tickets.length || order.payments.some((p) => p.refundedAt) ? 'cancelled' : 'expired';
  }
  const expiry = order.holdExpiresAt ?? fallbackExpiry;
  return order.status === 'pending' && expiry && Date.parse(expiry) <= now ? 'expired' : order.status;
}

export function dateInVietnam(value: string) {
  return new Date(Date.parse(value) + 7 * 3600000).toISOString().slice(0, 10);
}
export function dateForFilm(film: Pick<Movie, 'releaseDate' | 'nextShowtime'>, today: string) {
  const release = film.releaseDate.slice(0, 10);
  if (release > today) return release;
  const next = film.nextShowtime && dateInVietnam(film.nextShowtime);
  return next && next > today ? next : today;
}
export function validDay(value: string | null, min: string): value is string {
  if (!value || !/^\d{4}-\d{2}-\d{2}$/.test(value) || value < min) return false;
  const time = Date.parse(value);
  return Number.isFinite(time) && new Date(time).toISOString().slice(0, 10) === value;
}

export function catalogQuery(params: URLSearchParams) {
  const result = new URLSearchParams();
  for (const key of ['status', 'search', 'genreId']) {
    const v = params.get(key);
    if (v) result.set(key, v);
  }
  return result.toString();
}

export function trailerSource(value: string | null) {
  if (!value) return null;
  try {
    const url = new URL(value);
    if (!['http:', 'https:'].includes(url.protocol)) return null;
    const parts = url.pathname.split('/');
    const host = url.hostname.replace(/^(www|m)\./, '');
    const id =
      host === 'youtu.be'
        ? parts[1]
        : ['youtube.com', 'youtube-nocookie.com'].includes(host)
          ? ['embed', 'shorts'].includes(parts[1])
            ? parts[2]
            : url.searchParams.get('v')
          : null;
    if (id && /^[\w-]{11}$/.test(id))
      return { kind: 'embed', url: 'https://www.youtube-nocookie.com/embed/' + id + '?autoplay=1' };
    if (/\.(mp4|webm|ogv)$/i.test(url.pathname)) return { kind: 'video', url: url.href };
    return { kind: 'link', url: url.href };
  } catch {
    return null;
  }
}
