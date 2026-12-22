import test from 'node:test';
import { request } from '../src/api.ts';
import { catalogPath, save, showtimePath } from '../src/management/requests.ts';
import assert from 'node:assert/strict';
import {
  addDays,
  peakHours,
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

test('admin reads all products and saves to the public resource path', async (context) => {
  const calls = context.mock.method(globalThis, 'fetch', async () => Response.json({ code: 0, data: null }));
  const products = catalogPath('products');
  assert.equal(catalogPath('products', true), '/manage/products');
  assert.equal(catalogPath('ticketTypes'), '/ticket-types');
  assert.equal(catalogPath('seatTypes'), '/seat-types');
  await request(...save(products, { name: 'Popcorn', price: 50000, category: 'food' }));
  await request(...save(products, { isActive: false }, 4));
  await request('/genres/7', { method: 'DELETE', token: 'employee-token' });
  const [post, patch, remove] = calls.mock.calls.map((call) => call.arguments);
  assert.equal(post[0], '/api/products');
  assert.equal(post[1].method, 'POST');
  assert.equal(patch[0], '/api/products/4');
  assert.equal(patch[1].method, 'PATCH');
  assert.deepEqual(JSON.parse(patch[1].body), { isActive: false });
  assert.equal(remove[1].method, 'DELETE');
  assert.equal(remove[1].headers.Authorization, 'Bearer employee-token');
  assert.equal(remove[1].body, undefined);
});

test('business conflicts preserve server details but internal errors do not', async (context) => {
  let status = 409;
  const message = 'Tên phòng bị trùng';
  context.mock.method(globalThis, 'fetch', async () => Response.json({ code: 1, message }, { status }));
  await assert.rejects(request('/rooms/4'), { status, detail: message });
  status = 500;
  await assert.rejects(
    request('/rooms/4'),
    (error) => error.status === 500 && !error.detail && !error.message.includes(message),
  );
});

test('managers rely on the session cinema and admins can restrict the showtime list', () => {
  const path = '/manage/showtimes?from=2026-12-30&to=2026-12-30';
  assert.equal(showtimePath('2026-12-30'), path);
  assert.equal(showtimePath('2026-12-30', 2), path + '&cinemaId=2');
});

const row = { movieId: 1, startTime: '2026-12-31T17:10:00Z', seatCount: 100, soldCount: 10, checkedInCount: 8 };
test('occupancy includes empty screenings and revenue excludes concessions', () => {
  const summary = totals(
    [{ ticketRevenue: 110, productRevenue: 30 }, { ticketRevenue: 90 }],
    [row, { ...row, seatCount: 300, soldCount: 0, checkedInCount: 0 }],
  );
  assert.deepEqual(summary, { capacity: 400, sold: 10, admitted: 8, revenue: 200, screenings: 2, occupancy: 2.5 });
  assert.equal(totals([], []).occupancy, 0);
});

test('daily film rankings keep the server order and match screenings by film and local date', () => {
  const ranking = [
    { movieId: 2, title: 'Film', ticketCount: 2, revenue: 200 },
    { movieId: 1, title: 'Film', ticketCount: 10, revenue: 150 },
  ];
  const films = rankedFilms(
    ranking,
    [row, { ...row, startTime: '2026-12-31T16:30:00Z' }, { ...row, movieId: 2, soldCount: 2, checkedInCount: 0 }],
    '2027-01-01',
  );
  assert.deepEqual(
    films.map((f) => [f.movieId, f.sold, f.admitted, f.occupancy]),
    [
      [2, 2, 0, 2],
      [1, 10, 8, 10],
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

test('peak hours place Monday and Sunday at opposite ends and fill missing times with zero', () => {
  const matrix = peakHours([
    { hour: 0, dayOfWeek: 1, ticketCount: 2 },
    { hour: 23, dayOfWeek: 7, ticketCount: 8 },
  ]);
  assert.equal(matrix.length, 24);
  assert.deepEqual(matrix[0], [2, 0, 0, 0, 0, 0, 0]);
  assert.deepEqual(matrix[23], [0, 0, 0, 0, 0, 0, 8]);
  assert.equal(
    matrix.flat().reduce((x, y) => x + y, 0),
    10,
  );
});
