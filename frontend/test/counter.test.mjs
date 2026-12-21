import assert from 'node:assert/strict';
import test from 'node:test';
import { cashOptions, cleanCode, codeError, daysFrom, groupByFilm, remainingIdle } from '../src/counter/rules.ts';

test('the scanner accepts raw codes and normalized keyboard input, not arbitrary QR payloads', () => {
  assert.equal(cleanCode(' ab23 45we\r\n'), 'AB2345WE');
  assert.equal(codeError('ab2345we', 'booking'), '');
  assert.equal(codeError('ab2345we92', 'ticket'), '');
  assert.ok(codeError('https://example.com', 'booking'));
  assert.ok(codeError('AA23/78B', 'booking'));
  assert.ok(codeError(' ', 'ticket'));
});

test('ticket and booking codes cannot be swapped at pickup or check-in', () => {
  assert.match(codeError('ABCDEFGH12', 'booking'), /mã vé/);
  assert.match(codeError('ABCDEFGH', 'ticket'), /mã đặt vé/);
  assert.ok(codeError('ABCDE', 'ticket'));
  assert.ok(codeError('ABCDEFGH123', 'booking'));
});

test('the week picker includes the starting day and crosses calendar boundaries', () => {
  assert.deepEqual(daysFrom('2026-12-29'), [
    '2026-12-29',
    '2026-12-30',
    '2026-12-31',
    '2027-01-01',
    '2027-01-02',
    '2027-01-03',
    '2027-01-04',
  ]);
  assert.equal(daysFrom('2028-02-28')[1], '2028-02-29');
});

test('sales group showtimes by movie ID and keep chronological order within each film', () => {
  const shows = [3, 2, 3, 4].map((movieId, i) => ({ movie: { movieId, title: 'Same title' }, showtimeId: i }));
  assert.deepEqual(groupByFilm(shows), [[shows[0], shows[2]], [shows[1]], [shows[3]]]);
  assert.deepEqual(groupByFilm([]), []);
});

test('cash shortcuts are distinct tender amounts above the exact payment', () => {
  assert.deepEqual(cashOptions(90000), [100000, 500000]);
  assert.deepEqual(cashOptions(247500), [250000, 300000, 500000]);
  assert.deepEqual(cashOptions(500000), []);
});

test('idle reset rounds up the seconds and handles a backgrounded kiosk', () => {
  assert.equal(remainingIdle(90000, 0), 90);
  assert.equal(remainingIdle(90000, 75000), 15);
  assert.equal(remainingIdle(90000, 89999), 1);
  assert.equal(remainingIdle(90000, 90000), 0);
  assert.equal(remainingIdle(90000, 120000), 0);
});
