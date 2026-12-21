import type { Showtime } from '../api';

export type CodeKind = 'booking' | 'ticket';
export const lengths = { booking: 8, ticket: 10 };
export function cleanCode(value: string) {
  return value.replace(/\s/g, '').toUpperCase();
}

export function codeError(value: string, kind: CodeKind) {
  const code = cleanCode(value);
  if (!/^[A-Z0-9]+$/.test(code)) return 'Mã chỉ gồm chữ cái và chữ số.';
  if (code.length === lengths[kind]) return '';
  if (kind === 'booking' && code.length === lengths.ticket)
    return 'Đây là mã vé vào cửa. Hãy dùng mã đặt vé gồm 8 ký tự.';
  if (kind === 'ticket' && code.length === lengths.booking)
    return 'Đây là mã đặt vé. Hãy dùng mã 10 ký tự của từng vé.';
  return kind === 'booking' ? 'Mã đặt vé gồm 8 ký tự.' : 'Mã vé gồm 10 ký tự.';
}

export function groupByFilm(shows: Showtime[]) {
  const groups = new Map<number, Showtime[]>();
  for (const show of shows) {
    const id = show.movie.movieId;
    const items = groups.get(id) ?? [];
    items.push(show);
    groups.set(id, items);
  }
  return [...groups.values()];
}

export function daysFrom(date: string) {
  const start = Date.parse(date);
  return Array.from({ length: 7 }, (_, i) => new Date(start + i * 86400000).toISOString().slice(0, 10));
}

export function cashOptions(amount: number) {
  return [...new Set([5000, 10000, 50000, 100000, 500000].map((step) => Math.ceil(amount / step) * step))]
    .filter((value) => value > amount)
    .slice(0, 3);
}

export function remainingIdle(deadline: number, now: number) {
  return Math.max(0, Math.ceil((deadline - now) / 1000));
}
