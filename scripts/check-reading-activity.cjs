const assert = require('node:assert/strict');
process.env.TZ = 'UTC';
const {
  localDateKey,
  splitReadingSeconds,
  getActivityWeek,
  formatMinuteCount,
  formatMinutePhrase,
} = require('../src/readingActivity.cjs');

const start = new Date(2026, 11, 7, 23, 59, 50, 500);
const split = splitReadingSeconds(start.getTime(), 30);
assert.equal(split.get('2026-12-07'), 10, 'pre-midnight time stays on its local date');
assert.equal(split.get('2026-12-08'), 20, 'post-midnight time rolls into the next local date');
assert.equal([...split.values()].reduce((sum, seconds) => sum + seconds, 0), 30, 'date splitting preserves all recorded seconds');

const week = getActivityWeek([
  { date: '2026-12-08', seconds: 120 },
  { date: '2026-12-08', seconds: 30 },
  { date: '2026-12-10', seconds: 90 },
], new Date(2026, 11, 8, 12));
assert.deepEqual(week.map((day) => day.dateKey), [
  '2026-12-07', '2026-12-08', '2026-12-09', '2026-12-10', '2026-12-11', '2026-12-12', '2026-12-13',
], 'the activity chart starts on Monday and includes the full local week');
assert.equal(week[1].seconds, 150, 'multiple reading intervals on one date are summed');
assert.equal(week[3].seconds, 90);
assert.equal(week[1].label, 'Tue');
assert.equal(week[1].fullLabel, 'Tuesday');
assert.equal(getActivityWeek([], new Date(2026, 11, 8, 12), -1)[0].dateKey, '2026-11-30');

assert.equal(localDateKey(new Date(2026, 11, 8, 12)), '2026-12-08');
assert.equal(formatMinuteCount(0), '0');
assert.equal(formatMinuteCount(59), '<1');
assert.equal(formatMinuteCount(119), '1');
assert.equal(formatMinutePhrase(30), 'less than a minute');
assert.equal(formatMinutePhrase(60), '1 minute');
assert.equal(formatMinutePhrase(120), '2 minutes');

console.log('Reading activity checks passed: local-midnight split, Monday week bounds, aggregation, labels, and minute formatting.');
