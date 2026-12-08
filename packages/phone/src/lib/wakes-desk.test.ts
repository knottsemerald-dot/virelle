import { test } from 'node:test';
import assert from 'node:assert/strict';
import { bellClock, bellDays, hourLabel, hourLit, keepDaysCron, plainConditions } from './wakes-desk';

test('changing a bell\'s time keeps the days it rings on', () => {
  assert.equal(keepDaysCron('03:00', '30 2 * * 3'), '0 3 * * 3', 'a Wednesday bell stays a Wednesday bell');
  assert.equal(keepDaysCron('04:15', '0 4 */2 * *'), '15 4 */2 * *', 'every other night stays every other night');
  assert.equal(keepDaysCron('09:05', '0 5 * * *'), '5 9 * * *');
  assert.equal(keepDaysCron('09:05', null), '5 9 * * *');
  assert.equal(keepDaysCron('09:05', 'nonsense'), '5 9 * * *');
});

test('a bell\'s clock face and its days in plain words', () => {
  assert.deepEqual(bellClock('0 5 * * *'), { time: '5:00', half: 'am' });
  assert.deepEqual(bellClock('30 14 * * *'), { time: '2:30', half: 'pm' });
  assert.deepEqual(bellClock('0 0 * * *'), { time: '12:00', half: 'am' });
  assert.deepEqual(bellClock('@daily'), { time: '@daily', half: '' });
  assert.equal(bellDays('0 5 * * *'), null);
  assert.equal(bellDays('30 2 * * 3'), 'wednesdays');
  assert.equal(bellDays('15 3 * * 6'), 'saturdays');
  assert.equal(bellDays('0 4 */2 * *'), 'every other night');
  assert.equal(bellDays('0 9 * * 1-5'), 'weekdays');
  assert.equal(bellDays('0 9 * * 2,4'), 'tuesdays and thursdays');
  assert.equal(bellDays('0 9 1 1 *'), 'certain days');
});

test('the surprise window: hour names and which hours are lit', () => {
  assert.equal(hourLabel(9), '9 am');
  assert.equal(hourLabel(22), '10 pm');
  assert.equal(hourLabel(12), 'noon');
  assert.equal(hourLabel(24), 'midnight');
  assert.equal(hourLabel(26), '2 am, next day');
  assert.equal(hourLit(9, 9, 22), true);
  assert.equal(hourLit(22, 9, 22), false);
  assert.equal(hourLit(1, 20, 26), true, 'a window that runs past midnight lights the small hours');
  assert.equal(hourLit(3, 20, 26), false);
});

test('what sets a trigger off, in plain words', () => {
  assert.equal(plainConditions('[{"type":"presence_state","state":"active"}]'), "while you're active");
  assert.equal(plainConditions('[{"type":"time_window","after":"09:00"},{"type":"agent_free"}]'), "after 9:00 am, when we're free");
  assert.equal(plainConditions('[{"type":"time_window","after":"21:30","before":"23:00"}]'), 'between 9:30 pm and 11:00 pm');
  assert.equal(plainConditions('[{"type":"presence_transition","from":"offline","to":"active"}]'), 'when you go from offline to active');
  assert.equal(plainConditions('not json'), 'not json');
});
