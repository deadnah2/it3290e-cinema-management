import type { RevenueDay, Occupancy, TopMovie, PeakHour } from './models';

const dayMs = 86400000;
export function addDays(day: string, delta: number) {
  return new Date(Date.parse(day) + delta * dayMs).toISOString().slice(0, 10);
}
export function localTime(iso: string) {
  return new Date(Date.parse(iso) + 7 * 3600000).toISOString().slice(0, 16);
}
export function instant(local: string) {
  return new Date(local + ':00+07:00').toISOString();
}
function seatStats(rows: Occupancy[]) {
  let capacity = 0,
    sold = 0,
    admitted = 0;
  for (const row of rows) {
    capacity += row.seatCount;
    sold += row.soldCount;
    admitted += row.checkedInCount;
  }
  return {
    capacity,
    sold,
    admitted,
    screenings: rows.length,
    occupancy: capacity ? Math.round((1000 * sold) / capacity) / 10 : 0,
  };
}

export function totals(days: RevenueDay[], rows: Occupancy[]) {
  return { ...seatStats(rows), revenue: days.reduce((sum, day) => sum + day.ticketRevenue, 0) };
}

// The ranking endpoint orders by net ticket revenue. Occupancy includes empty screenings too.
export function rankedFilms(ranking: TopMovie[], shows: Occupancy[], day?: string) {
  const byId = new Map<number, Occupancy[]>();
  for (const show of shows) {
    if (day && localTime(show.startTime).slice(0, 10) !== day) continue;
    const group = byId.get(show.movieId) ?? [];
    group.push(show);
    byId.set(show.movieId, group);
  }
  return ranking.map((film) => ({
    ...seatStats(byId.get(film.movieId) ?? []),
    ...film,
    sold: film.ticketCount,
  }));
}
export function validateVoucher(
  start: string,
  end: string,
  percent: boolean,
  value: number,
  limit: number | null,
  used: number,
) {
  if (end <= start) return 'The end time must be after the start time.';
  if (percent && value > 100) return 'A percentage discount cannot exceed 100%.';
  if (limit !== null && limit < used) return 'The limit cannot be lower than the number of redemptions.';
}
export function overlaps(
  shows: { roomId: number; showtimeId: number; startTime: string; endTime: string; status: string }[],
  room: number,
  start: number,
  end: number,
  id?: number,
) {
  return shows.some(
    (s) =>
      s.roomId === room &&
      s.showtimeId !== id &&
      s.status !== 'cancelled' &&
      Date.parse(s.startTime) < end &&
      Date.parse(s.endTime) > start,
  );
}

export function peakHours(rows: PeakHour[]) {
  const matrix = Array.from({ length: 24 }, () => Array<number>(7).fill(0));
  for (const { hour, dayOfWeek, ticketCount } of rows) matrix[hour][dayOfWeek - 1] = ticketCount;
  return matrix;
}
