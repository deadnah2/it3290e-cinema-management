import test from 'node:test';
import assert from 'node:assert/strict';
import {
  addDays,
  instant,
  localTime,
  totals,
  rankedFilms,
  validateVoucher,
  overlaps,
} from '../src/management/metrics.ts';

test('management dates round-trip in Vietnam time across the UTC date boundary', () => {
  assert.equal(instant('2027-01-01T00:30'), '2026-12-31T17:30:00.000Z');
  assert.equal(localTime('2026-12-31T17:30:00Z'), '2027-01-01T00:30');
  assert.equal(addDays('2027-01-01', -1), '2026-12-31');
});

const row = { movieId: 1, title: 'Film', capacity: 100, sold: 10, admitted: 8, revenue: 100.49, screenings: 1 };
test('occupancy is weighted by seat count and revenue is rounded after summing', () => {
  const summary = totals([row, { ...row, capacity: 300, sold: 90 }]);
  assert.deepEqual(summary, {
    capacity: 400,
    sold: 100,
    admitted: 16,
    revenue: 201,
    screenings: 2,
    occupancy: 25,
  });
  assert.equal(totals([]).occupancy, 0);
});

test('rankings group by movie ID even when titles are identical', () => {
  const films = rankedFilms([row, { ...row, movieId: 2, revenue: 330 }, row]);
  assert.deepEqual(
    films.map((f) => [f.movieId, f.revenue]),
    [
      [2, 330],
      [1, 201],
    ],
  );
});

test('a room is available exactly at the end of its cleaning window', () => {
  const start = Date.parse('2026-12-31T15:00:00Z');
  const end = start + 135 * 60000;
  const show = {
    showtimeId: 4,
    roomId: 2,
    status: 'scheduled',
    startTime: new Date(start).toISOString(),
    endTime: new Date(end).toISOString(),
  };
  assert.ok(overlaps([show], 2, end - 1, end + 9000));
  assert.ok(!overlaps([show], 2, end, end + 9000));
  assert.ok(!overlaps([show], 1, start, end));
  assert.ok(!overlaps([show], 2, start, end, 4));
  assert.ok(!overlaps([{ ...show, status: 'cancelled' }], 2, start, end));
});

test('voucher validation separates amount, percent, timing and redemptions', () => {
  const a = '2026-12-01',
    b = '2026-12-02';
  assert.ok(validateVoucher(a, a, false, 1000, null, 0));
  assert.ok(validateVoucher(a, b, true, 101, null, 0));
  assert.ok(validateVoucher(a, b, true, 10, 1, 2));
  assert.equal(validateVoucher(a, b, true, 100, 2, 2), undefined);
  assert.equal(validateVoucher(a, b, false, 50000, null, 2), undefined);
});
