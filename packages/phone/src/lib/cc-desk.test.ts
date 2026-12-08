import { test } from 'node:test';
import assert from 'node:assert/strict';
import { cycleLengths, cycleRing, dayFile, eventTone, flipDigits, flowLit, jarFill, likelyPeriodDays, monthCells, padLine, periodDays, shortDay, ticketTime } from './cc-desk';

test('the wall calendar starts weeks on Sunday and fills the corners', () => {
  const dec = monthCells(2026, 11);
  assert.equal(dec.length % 7, 0);
  assert.deepEqual(dec[0], { date: '2026-11-29', day: 29, out: true }, 'December 2026 opens on a Tuesday');
  assert.deepEqual(dec[2], { date: '2026-12-01', day: 1, out: false });
  assert.equal(dec.filter((c) => !c.out).length, 31);
  assert.equal(dec[dec.length - 1].date, '2027-01-02');
  assert.equal(monthCells(2026, 1).length, 28, 'February 2026 is exactly four weeks');
});

test('days and times are written the way the drawing shows them', () => {
  assert.equal(dayFile('2026-12-10'), 'thu_dec_10.day');
  assert.equal(shortDay('2026-12-21'), 'dec 21');
  assert.equal(shortDay(undefined), '—');
  assert.deepEqual(ticketTime('14:00'), { big: '2:00', small: 'pm' });
  assert.deepEqual(ticketTime('00:30'), { big: '12:30', small: 'am' });
  assert.deepEqual(ticketTime(null), { big: 'all', small: 'day' });
  assert.equal(eventTone('health'), 'hi');
  assert.equal(eventTone('something else'), '3');
});

test('countdown digits, the jar and the notepads', () => {
  assert.deepEqual(flipDigits(7), ['0', '7']);
  assert.deepEqual(flipDigits(120), ['1', '2', '0']);
  assert.equal(jarFill(0), 0);
  assert.equal(jarFill(3), 60);
  assert.equal(jarFill(9), 100);
  assert.equal(padLine(0, 0), 'empty');
  assert.equal(padLine(6, 4), '2 of 6 done');
  assert.equal(padLine(3, 0), 'all done');
});

test('the cycle dial and the likely-period days', () => {
  const ring = cycleRing(14, 28, 5);
  assert.deepEqual(ring.stops, [17.9, 46.4, 57.1]);
  assert.equal(ring.pin, 173.6);
  assert.equal(cycleRing(40, 28, 5).pin, 353.6, 'a late day rests at the end of the ring, not past it');
  assert.deepEqual([...likelyPeriodDays('2026-12-30', 4)], ['2026-12-30', '2026-12-31', '2027-01-01', '2027-01-02']);
  assert.equal(likelyPeriodDays(undefined, 5).size, 0);
  assert.deepEqual(cycleLengths([{ start_date: '2026-11-09' }, { start_date: '2026-10-12' }, { start_date: '2026-09-13' }]), [{ from: '2026-09-13', days: 29 }, { from: '2026-10-12', days: 28 }]);
  assert.equal(periodDays('2026-11-09', '2026-11-13'), 5);
  assert.equal(periodDays('2026-11-09', null), null);
  assert.equal(flowLit('spotting'), 1);
  assert.equal(flowLit('heavy'), 4);
  assert.equal(flowLit('none'), 0);
});
