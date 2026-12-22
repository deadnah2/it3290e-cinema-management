import assert from 'node:assert/strict';
import test from 'node:test';
import { ApiError, query, request } from '../src/api.ts';
import { clock, dateOnly, screeningDate, screeningTime, shortDate } from '../src/format.ts';

const envelope = (code, data, message = 'success') => ({ message, code, params: null, data });

test('unwraps both success statuses and sends the token only when supplied', async context => {
  const calls = context.mock.method(globalThis, 'fetch', (_path, options) =>
    Promise.resolve(Response.json(envelope(0, { id: 1 }), { status: options.body ? 201 : 200 })));

  assert.deepEqual(await request('/genres'), { id: 1 });
  assert.deepEqual(await request('/bookings', { body: { showtimeId: 1 }, token: 'test-token' }), { id: 1 });
  assert.equal(calls.mock.calls[0].arguments[1].headers.Authorization, undefined);
  assert.equal(calls.mock.calls[1].arguments[1].headers.Authorization, 'Bearer test-token');
  assert.equal(calls.mock.calls[1].arguments[1].body, '{"showtimeId":1}');
});

for (const [status, code, message, expected] of [
  [400, 5, 'phone: phone phải gồm đúng 10 chữ số', ''],
  [401, 2, 'Chưa đăng nhập', ''],
  [403, 3, 'WRONG_CINEMA: Vé của rạp khác', 'WRONG_CINEMA'],
  [404, 4, 'Không tìm thấy', ''],
  [409, 6, 'BOOKING_EXPIRED: Đơn đã hết hạn', 'BOOKING_EXPIRED'],
  [500, 1, 'private server details', ''],
]) {
  test('normalizes HTTP ' + status, async context => {
    context.mock.method(globalThis, 'fetch', async () => Response.json(envelope(code, null, message), { status }));
    await assert.rejects(request('/test'), error =>
      error instanceof ApiError && error.status === status && error.identifier === expected &&
      (status < 500 || !error.message.includes(message)));
  });
}

test('distinguishes a connection failure from an HTTP rejection', async context => {
  context.mock.method(globalThis, 'fetch', async () => { throw new TypeError('offline'); });
  await assert.rejects(request('/genres'), { status: 0 });
});

test('query strings preserve Vietnamese accents and zero points', () => {
  const search = new URLSearchParams(query({ search: 'Bầu Trời', points: 0, voucherCode: '' }));
  assert.equal(search.get('search'), 'Bầu Trời');
  assert.equal(search.get('points'), '0');
  assert.equal(search.has('voucherCode'), false);
});

test('screening times use Vietnam time regardless of the system timezone', () => {
  const original = process.env.TZ;
  try {
    for (const timezone of ['Pacific/Honolulu', 'Pacific/Auckland']) {
      process.env.TZ = timezone;
      assert.equal(clock('2026-12-21T16:15:00Z'), '23:15');
      assert.equal(screeningDate('2026-12-21T16:59:00Z'), '2026-12-21');
      assert.equal(screeningDate('2026-12-21T17:00:00Z'), '2026-12-22');
      assert.equal(screeningTime('2026-12-21T18:15:00Z'), '01:15 · 22 Dec 2026');
      assert.equal(dateOnly('2003-05-12T00:00:00Z'), '12 May 2003');
      assert.equal(shortDate('2026-12-01'), '1 Dec');
    }
  } finally {
    if (original === undefined) delete process.env.TZ;
    else process.env.TZ = original;
  }
});
