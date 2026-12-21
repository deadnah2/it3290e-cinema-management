import assert from 'node:assert/strict';
import test from 'node:test';
import {
  activeHold,
  bookingState,
  catalogQuery,
  dateForFilm,
  normalizeTitle,
  orderState,
  ticketState,
  trailerSource,
  validDay,
} from '../src/customer/rules.ts';

const start = '2026-12-21T13:00:00Z';
const close = Date.parse('2026-12-21T13:30:00Z');
const unpaid = {
  status: 'pending',
  tickets: [],
  payments: [],
  showtime: { status: 'scheduled' },
  holdExpiresAt: start,
};

test('a reservation is resumable only for its owner and strictly before expiry', () => {
  const deadline = Date.parse(start);
  assert.equal(activeHold('customer:1', 'customer:1', deadline, deadline - 1), true);
  assert.equal(activeHold('customer:2', 'customer:1', deadline, deadline - 1), false);
  assert.equal(activeHold('customer:1', 'customer:1', deadline, deadline), false);
  assert.equal(activeHold('customer:1', 'customer:1', NaN, deadline), false);
});

test('server expiry wins over session storage even before the cleanup job runs', () => {
  const deadline = Date.parse(start);
  assert.equal(orderState(unpaid, deadline - 1), 'pending');
  assert.equal(orderState(unpaid, deadline, '2026-12-22T00:00:00Z'), 'expired');
  assert.equal(orderState({ ...unpaid, holdExpiresAt: undefined }, deadline, start), 'expired');
  assert.equal(orderState({ ...unpaid, status: 'paid' }, deadline), 'paid');
});

test('a released unpaid order is distinct from a cancelled screening or a refund', () => {
  const released = { ...unpaid, status: 'cancelled' };
  assert.equal(orderState(released, close), 'expired');
  assert.equal(orderState({ ...released, showtime: { status: 'cancelled' } }, close), 'cancelled');
  assert.equal(orderState({ ...released, payments: [{ refundedAt: start }] }, close), 'cancelled');
  assert.equal(orderState({ ...released, tickets: [{}] }, close), 'cancelled');
});

test('entry closes strictly after 30 minutes and a scanned ticket stays used', () => {
  assert.equal(ticketState(start, false, close), 'upcoming');
  assert.equal(ticketState(start, false, close + 1), 'expired');
  assert.equal(ticketState(start, false, close + 86400000), 'expired');
  assert.equal(ticketState(start, true, close + 1), 'used');
});

test('a group still has usable tickets until every seat is checked in or the gate closes', () => {
  const row = { startTime: start, ticketCount: 2, checkedInCount: 1, status: 'paid' };
  assert.equal(bookingState(row, close), 'upcoming');
  assert.equal(bookingState(row, close + 1), 'expired');
  assert.equal(bookingState({ ...row, checkedInCount: 2 }, close + 1), 'used');
  assert.equal(bookingState({ ...row, status: 'cancelled' }, close), 'cancelled');
});

test('catalogue links round-trip the filters without leaking checkout parameters', () => {
  const params = new URLSearchParams({
    status: 'coming_soon',
    search: 'Đội & A+B',
    genreId: '4',
    date: '2026-12-30',
    next: '/checkout/1',
  });
  assert.deepEqual(Object.fromEntries(new URLSearchParams(catalogQuery(params))), {
    status: 'coming_soon',
    search: 'Đội & A+B',
    genreId: '4',
  });
  assert.ok(normalizeTitle('BIỆT ĐỘI BẦU TRỜI').includes('doi bau troi'));
});

test('an upcoming title opens on release day, a released one uses the next local screening', () => {
  const movie = { releaseDate: '2026-12-25T00:00:00Z', nextShowtime: '2026-12-27T17:15:00Z' };
  assert.equal(dateForFilm(movie, '2026-12-20'), '2026-12-25');
  assert.equal(dateForFilm(movie, '2026-12-26'), '2026-12-28');
  assert.equal(dateForFilm({ ...movie, nextShowtime: null }, '2026-12-26'), '2026-12-26');
  assert.equal(validDay('2026-12-24', '2026-12-25'), false);
  assert.equal(validDay('2027-02-29', '2026-12-25'), false);
  assert.equal(validDay('2026-12-25', '2026-12-25'), true);
});

test('only recognized YouTube URLs embed, direct video and external links are separate', () => {
  const embed = { kind: 'embed', url: 'https://www.youtube-nocookie.com/embed/Abcd0123-_4?autoplay=1' };
  assert.deepEqual(trailerSource('https://youtu.be/Abcd0123-_4'), embed);
  assert.deepEqual(trailerSource('https://www.youtube.com/watch?v=Abcd0123-_4'), embed);
  assert.equal(trailerSource('https://example.test/trailer.mp4?v=3').kind, 'video');
  assert.equal(trailerSource('https://youtube.com.example.test/watch?v=Abcd0123-_4').kind, 'link');
  for (const url of [null, 'bad', 'javascript:alert(1)', 'data:text/html,example']) {
    assert.equal(trailerSource(url), null);
  }
});
